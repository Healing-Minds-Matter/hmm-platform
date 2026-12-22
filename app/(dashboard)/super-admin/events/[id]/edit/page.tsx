import { notFound, redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { SaEventSheetStandalone } from '../../sa-event-sheet'
import { loadEditEvent } from '../../sa-event-sheet-data'

export const metadata = { title: 'Edit Event — HMM Super Admin' }

// Opened directly (a link or a reload): the same sheet, as a card on the page.
export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const props = await loadEditEvent(id, user.id)
  if (!props) notFound()

  return <SaEventSheetStandalone event={props.event} clubs={props.clubs} />
}
