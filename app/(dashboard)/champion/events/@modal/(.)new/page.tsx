import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { mayScheduleEvents } from '@/lib/champion/permissions.server'
import { ChampionEventSheetModal, NoEventPermissionModal } from '../../event-sheet'

export const metadata = { title: 'Schedule Event — HMM Champion' }

export default async function InterceptedNewChampionEventPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase
    .from('profiles')
    .select('club_id, clubs!profiles_club_id_fkey(id, name)')
    .eq('id', user.id)
    .single()
  if (!profile?.club_id) return null
  if (!(await mayScheduleEvents(supabase))) return <NoEventPermissionModal />

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const club = profile.clubs as any

  return <ChampionEventSheetModal ownClub={{ id: club.id, name: club.name }} />
}
