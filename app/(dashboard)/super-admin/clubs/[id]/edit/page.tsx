import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ClubEditForm } from './club-edit-form'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Edit Club — HMM Super Admin' }

export default async function EditClubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: club } = await supabase
    .from('clubs')
    .select('id, club_code, name, location, district, description, contact_email, contact_phone, is_active')
    .eq('id', id)
    .single()

  if (!club) notFound()

  return (
    // Opened directly (not from the club page): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[500px] overflow-hidden rounded-2xl">
        <ClubEditForm club={club} />
      </div>
    </div>
  )
}
