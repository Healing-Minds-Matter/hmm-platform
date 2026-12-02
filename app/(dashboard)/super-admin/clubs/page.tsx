import { createClient } from '@/lib/supabase/server'
import { parseClubListParams } from '@/lib/club-list'
import { loadClubListRows } from '@/lib/club-list.server'
import { ClubsList } from './clubs-list'

export const metadata = { title: 'Clubs — HMM Super Admin' }

export default async function ClubsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; district?: string; sort?: string; page?: string; view?: string; club?: string }>
}) {
  const raw = await searchParams
  const params = parseClubListParams(raw)
  const all = await loadClubListRows(await createClient())
  return <ClubsList all={all} params={params} openClubId={raw.club} />
}
