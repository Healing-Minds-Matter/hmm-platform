import { createClient } from '@/lib/supabase/server'
import { parseChampionListParams } from '@/lib/champion-list'
import { loadChampionListRows } from '@/lib/champion-list.server'
import { ChampionsList } from './champions-list'

export const metadata = { title: 'Champions — HMM Super Admin' }

export default async function ChampionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; club?: string; status?: string; cert?: string; cstatus?: string; page?: string; champion?: string }>
}) {
  const raw = await searchParams
  const params = parseChampionListParams(raw)
  const { rows, clubs, types } = await loadChampionListRows(await createClient())
  return <ChampionsList all={rows} clubs={clubs} types={types} params={params} openChampionId={raw.champion} />
}
