import { notFound, redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { SaEventSheetModal } from '../../../sa-event-sheet'
import { loadEditEvent } from '../../../sa-event-sheet-data'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Edit Event — HMM Super Admin' }

// Edit event, opened from the event details: the redesigned side sheet (HMM-334).
export default async function InterceptedEditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const props = await loadEditEvent(id, user.id)
  if (!props) notFound()

  return <SaEventSheetModal event={props.event} clubs={props.clubs} />
}
