import { editClubOptions } from '@/lib/club-options'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { pendingEmailChange } from '@/lib/email-change.server'
import { EditChampionModal } from './edit-champion-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Edit Champion — HMM Super Admin' }

export default async function InterceptedEditChampionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: champion }, { data: clubs }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, phone, title, club_id, version')
      .eq('id', id)
      .eq('role', 'champion')
      .single(),
    supabase
      .from('clubs')
      .select('id, name, is_active')
      .order('name'),
  ])

  if (!champion) notFound()
  // HMM-571: a sign-in email change still waiting for confirmation.
  const pendingEmail = await pendingEmailChange(champion.id)

  return <EditChampionModal champion={champion} clubs={editClubOptions(clubs ?? [], champion.club_id)} pendingEmail={pendingEmail} />
}
