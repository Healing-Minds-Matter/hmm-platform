import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadCertSummary, type CertSummary } from '@/lib/cert-summary.server'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import type { ChampionListRow } from '@/lib/champion-list'

type ChampionDbRow = Omit<ChampionListRow, 'club' | 'gatekeepers' | 'certs'> & {
  club_id: string | null
  clubs: { id: string; name: string; district: string | null; is_active: boolean } | null
}

/**
 * Every Champion with the Champions list's figures (portal redesign, Dec 2026):
 * their club, the club's active Gatekeepers and their current certificates.
 * Same rules as before the redesign. Also every club (for the club filter) and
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
      .select('id, full_name, email, phone, title, is_active, created_at, club_id, clubs!profiles_club_id_fkey(id, name, district, is_active)')
      .eq('role', 'champion')
      .order('id').range(from, to) as unknown as PromiseLike<{ data: ChampionDbRow[] | null; error: { message: string } | null }>),
    fetchAllRows<{ club_id: string | null }>((from, to) => supabase
      .from('profiles').select('club_id').eq('role', 'gatekeeper').eq('is_active', true).not('club_id', 'is', null)
      .order('id').range(from, to)),
    supabase.from('clubs').select('id, name').order('name'),
    loadCertSummary(supabase),
  ])

  const gatekeepersByClub = new Map<string, number>()
  for (const g of gkRows) {
    if (g.club_id) gatekeepersByClub.set(g.club_id, (gatekeepersByClub.get(g.club_id) ?? 0) + 1)
  }

  const rows = champions.map(({ club_id, clubs: club, ...c }) => ({
    ...c,
    club: club ?? null,
    gatekeepers: club_id ? gatekeepersByClub.get(club_id) ?? 0 : 0,
    certs: summary.byHolder.get(c.id) ?? [],
  }))
  return { rows, clubs: clubs ?? [], types: summary.types }
}
