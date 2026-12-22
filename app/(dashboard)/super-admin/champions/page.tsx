import { createClient } from '@/lib/supabase/server'
import { parseChampionListParams } from '@/lib/champion-list'
import { championClubIds, loadChampionListRows, loadChampions } from '@/lib/champion-list.server'
import { loadClubFigures } from '@/lib/club-figures'
import { ChampionsList } from './champions-list'

export const metadata = { title: 'Champions — HMM Super Admin' }

export default async function ChampionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; club?: string; status?: string; cert?: string; cstatus?: string; page?: string; champion?: string }>
}) {
  const raw = await searchParams
  const params = parseChampionListParams(raw)
  const supabase = await createClient()
  const base = await loadChampions(supabase)
  const clubIds = championClubIds(base)
  // The database counts each club's active Gatekeepers (club_list_figures,
  // HMM-457), and certificates are read for Champions only.
  const { rows, clubs, types } = await loadChampionListRows(supabase, base, await loadClubFigures(supabase, clubIds))
  return <ChampionsList all={rows} clubs={clubs} types={types} params={params} openChampionId={raw.champion} />
}
