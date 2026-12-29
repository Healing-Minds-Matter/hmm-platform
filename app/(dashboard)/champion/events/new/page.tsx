import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { mayScheduleEvents } from '@/lib/champion/permissions.server'
import { ChampionEventSheetStandalone, NoEventPermissionStandalone } from '../event-sheet'

export const metadata = { title: 'Schedule Event — HMM Champion' }

export default async function NewChampionEventPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase
    .from('profiles')
    .select('club_id, clubs!profiles_club_id_fkey(id, name)')
    .eq('id', user.id)
    .single()
  if (!profile?.club_id) redirect('/champion')
  if (!(await mayScheduleEvents(supabase))) return <NoEventPermissionStandalone />

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const club = profile.clubs as any

  // Opened directly (a link or a reload): the sheet, as a card on the page.
  return <ChampionEventSheetStandalone ownClub={{ id: club.id, name: club.name }} />
}
