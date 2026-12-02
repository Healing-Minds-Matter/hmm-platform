import { createClient } from '@/lib/supabase/server'
import { parseClubListParams } from '@/lib/club-list'
import { loadClubListRows } from '@/lib/club-list.server'
import { ClubsList } from './clubs-list'

export const metadata = { title: 'Clubs — HMM Super Admin' }

export default async function ClubsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; district?: string; sort?: string; page?: string }>
}) {
  const params = parseClubListParams(await searchParams)
  const all = await loadClubListRows(await createClient())
  return <ClubsList all={all} params={params} />
}
