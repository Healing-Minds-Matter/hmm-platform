import { createClient } from '@/lib/supabase/server'
import { parseClubListParams } from '@/lib/club-list'
import { loadClubListRows, loadClubs } from '@/lib/club-list.server'
import { loadClubFigures } from '@/lib/club-figures'
import { ClubsList } from './clubs-list'

export const metadata = { title: 'Clubs — HMM Super Admin' }

export default async function ClubsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; district?: string; sort?: string; page?: string; view?: string; club?: string }>
}) {
  const raw = await searchParams
  const params = parseClubListParams(raw)
  const supabase = await createClient()
  const clubs = await loadClubs(supabase)
  const clubIds = clubs.map(c => c.id)
  // The database counts each club's members and certified people in one
  // grouped query (club_list_figures, HMM-457), so no rows are loaded to count.
  const all = await loadClubListRows(supabase, clubs, await loadClubFigures(supabase, clubIds))
  return <ClubsList all={all} params={params} openClubId={raw.club} />
}
