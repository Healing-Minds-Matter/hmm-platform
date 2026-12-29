import { editClubOptions } from '@/lib/club-options'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { pendingEmailChange } from '@/lib/email-change.server'
import { ChampionEditForm } from './champion-edit-form'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Edit Champion — HMM Super Admin' }

export default async function EditChampionPage({ params }: { params: Promise<{ id: string }> }) {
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

  return (
    // Opened directly (not from the champion page): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[500px] overflow-hidden rounded-2xl">
        <ChampionEditForm champion={champion} clubs={editClubOptions(clubs ?? [], champion.club_id)} pendingEmail={pendingEmail} />
      </div>
    </div>
  )
}
