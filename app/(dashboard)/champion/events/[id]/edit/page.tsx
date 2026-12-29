import { notFound, redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { mayScheduleEvents } from '@/lib/champion/permissions.server'
import { ChampionEventSheetStandalone, NoEventPermissionStandalone } from '../../event-sheet'
import { loadEventForEdit } from '@/app/(dashboard)/super-admin/events/load-event-for-edit'

export const metadata = { title: 'Edit Event — HMM Champion' }

export default async function EditChampionEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())
  if (!(await mayScheduleEvents(supabase))) return <NoEventPermissionStandalone editing />

  // Unchanged rule: null when the event is cancelled or not theirs to edit.
  const props = await loadEventForEdit(id, user.id)
  if (!props?.ownClub) notFound()

  // Opened directly (a link or a reload): the sheet, as a card on the page.
  return <ChampionEventSheetStandalone event={props.event} ownClub={props.ownClub} />
}
