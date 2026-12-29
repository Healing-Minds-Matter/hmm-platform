import { editClubOptions } from '@/lib/club-options'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { pendingEmailChange } from '@/lib/email-change.server'
import { EditGatekeeperModal } from './edit-gatekeeper-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Edit Gatekeeper — HMM Super Admin' }

export default async function InterceptedEditGatekeeperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: gatekeeper }, { data: clubs }, { data: champions }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, phone, preferred_language, club_id, version, gatekeeper_code, is_active')
      .eq('id', id)
      .eq('role', 'gatekeeper')
      .single(),
    supabase.from('clubs').select('id, name, club_code, is_active').order('name'),
    supabase.from('profiles').select('id, full_name, club_id').eq('role', 'champion').eq('is_active', true).order('full_name'),
  ])

  if (!gatekeeper) notFound()
  // HMM-571: a sign-in email change still waiting for confirmation.
  const pendingEmail = await pendingEmailChange(gatekeeper.id)

  return <EditGatekeeperModal gatekeeper={gatekeeper} clubs={editClubOptions(clubs ?? [], gatekeeper.club_id)} champions={champions ?? []} pendingEmail={pendingEmail} />
}
