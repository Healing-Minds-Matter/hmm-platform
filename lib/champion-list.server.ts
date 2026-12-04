import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadCertSummary, type CertSummary } from '@/lib/cert-summary.server'
import { certifiedFigures } from '@/lib/cert-summary'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import type { ChampionListRow } from '@/lib/champion-list'

type ChampionDbRow = Omit<ChampionListRow, 'club' | 'gatekeepers' | 'certs' | 'clubGatekeepers' | 'clubCertified' | 'clubPeople'> & {
  club_id: string | null
  clubs: { id: string; name: string; district: string | null; is_active: boolean } | null
}

/**
 * Every Champion with the Champions list's figures (portal redesign, Dec 2026):
 * their club, the club's active Gatekeepers and their current certificates.
 * Same rules as before the redesign. For the quick-view panel, also each
 * club's Gatekeepers (active or not) and how many of its active Champions and
 * Gatekeepers hold a current certificate (same rules as the Clubs list). Also every club (for the club filter) and
 * the certification types (for the certification filter and chips).
 * People are read in batches so nobody past 1,000 is left out (HMM-442).
 */
export async function loadChampionListRows(supabase: SupabaseClient): Promise<{
  rows: ChampionListRow[]
  clubs: { id: string; name: string }[]
  types: CertSummary['types']
}> {
  const [champions, gkRows, { data: clubs }, summary] = await Promise.all([
    fetchAllRows<ChampionDbRow>((from, to) => supabase
      .from('profiles')
      .select('id, full_name, email, phone, title, is_active, deactivation_reason, created_at, club_id, clubs!profiles_club_id_fkey(id, name, district, is_active)')
      .eq('role', 'champion')
      .order('id').range(from, to) as unknown as PromiseLike<{ data: ChampionDbRow[] | null; error: { message: string } | null }>),
    fetchAllRows<{ id: string; club_id: string | null; is_active: boolean }>((from, to) => supabase
      .from('profiles').select('id, club_id, is_active').eq('role', 'gatekeeper').not('club_id', 'is', null)
      .order('id').range(from, to)),
    supabase.from('clubs').select('id, name').order('name'),
    loadCertSummary(supabase),
  ])

  const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1)
  const gatekeepersByClub = new Map<string, number>()
  const allGatekeepersByClub = new Map<string, number>()
  // Each club's active Champions and Gatekeepers, for its certified figures.
  const peopleByClub = new Map<string, string[]>()
  const addPerson = (clubId: string, id: string) => peopleByClub.set(clubId, [...(peopleByClub.get(clubId) ?? []), id])
  for (const g of gkRows) {
    if (!g.club_id) continue
    add(allGatekeepersByClub, g.club_id)
    if (!g.is_active) continue
    add(gatekeepersByClub, g.club_id)
    addPerson(g.club_id, g.id)
  }
  for (const c of champions) if (c.club_id && c.is_active) addPerson(c.club_id, c.id)
  const figuresByClub = new Map([...peopleByClub].map(([clubId, people]) => [clubId, certifiedFigures(summary.byHolder, people)]))

  const rows = champions.map(({ club_id, clubs: club, ...c }) => ({
    ...c,
    club: club ?? null,
    gatekeepers: club_id ? gatekeepersByClub.get(club_id) ?? 0 : 0,
    certs: summary.byHolder.get(c.id) ?? [],
    clubGatekeepers: club_id ? allGatekeepersByClub.get(club_id) ?? 0 : 0,
    clubCertified: club_id ? figuresByClub.get(club_id)?.certified ?? 0 : 0,
    clubPeople: club_id ? figuresByClub.get(club_id)?.total ?? 0 : 0,
  }))
  return { rows, clubs: clubs ?? [], types: summary.types }
}
