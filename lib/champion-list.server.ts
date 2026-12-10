import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadCertSummary, type CertSummary } from '@/lib/cert-summary.server'
import type { ClubFigures } from '@/lib/club-figures'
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
 * Champions are read in batches so nobody past 1,000 is left out (HMM-442).
 *
 * HMM-457: the database counts each club's active Gatekeepers, people and
 * certified people (club_list_figures; the page calls loadClubFigures), and certificates
 * are read for Champions only, never everyone's. Only inactive Gatekeepers are
 * read row by row, for the quick view's "all Gatekeepers" figure.
 */
export type ChampionBase = { champions: ChampionDbRow[]; inactiveGkRows: { club_id: string | null }[]; clubs: { id: string; name: string }[] }

/** Every Champion, inactive Gatekeepers' clubs and every club. The page then
 *  asks the database for the Champions' clubs' figures (loadClubFigures) and
 *  passes both to loadChampionListRows. */
export async function loadChampions(supabase: SupabaseClient): Promise<ChampionBase> {
  const [champions, inactiveGkRows, { data: clubs }] = await Promise.all([
    fetchAllRows<ChampionDbRow>((from, to) => supabase
      .from('profiles')
      .select('id, full_name, email, phone, title, is_active, deactivation_reason, created_at, club_id, clubs!profiles_club_id_fkey(id, name, district, is_active)')
      .eq('role', 'champion')
      .order('id').range(from, to) as unknown as PromiseLike<{ data: ChampionDbRow[] | null; error: { message: string } | null }>),
    fetchAllRows<{ club_id: string | null }>((from, to) => supabase
      .from('profiles').select('club_id').eq('role', 'gatekeeper').eq('is_active', false).not('club_id', 'is', null)
      .order('id').range(from, to)),
    supabase.from('clubs').select('id, name').order('name'),
  ])
  return { champions, inactiveGkRows, clubs: clubs ?? [] }
}

/** The Champions' clubs, for loadClubFigures. */
export const championClubIds = (base: ChampionBase) =>
  [...new Set(base.champions.map(c => c.club_id).filter((id): id is string => !!id))]

export async function loadChampionListRows(supabase: SupabaseClient, { champions, inactiveGkRows, clubs }: ChampionBase, figures: Map<string, ClubFigures>): Promise<{
  rows: ChampionListRow[]
  clubs: { id: string; name: string }[]
  types: CertSummary['types']
}> {
  const summary = await loadCertSummary(supabase, champions.map(c => c.id))
  const inactiveGatekeepersByClub = new Map<string, number>()
  for (const g of inactiveGkRows) {
    if (g.club_id) inactiveGatekeepersByClub.set(g.club_id, (inactiveGatekeepersByClub.get(g.club_id) ?? 0) + 1)
  }

  const rows = champions.map(({ club_id, clubs: club, ...c }) => {
    const f = club_id ? figures.get(club_id) : undefined
    return {
      ...c,
      club: club ?? null,
      gatekeepers: f?.gatekeepers ?? 0,
      certs: summary.byHolder.get(c.id) ?? [],
      clubGatekeepers: club_id ? (f?.gatekeepers ?? 0) + (inactiveGatekeepersByClub.get(club_id) ?? 0) : 0,
      clubCertified: f?.certified ?? 0,
      clubPeople: f?.people ?? 0,
    }
  })
  return { rows, clubs, types: summary.types }
}
