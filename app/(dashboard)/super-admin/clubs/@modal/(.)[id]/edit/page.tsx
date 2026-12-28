import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EditClubModal } from './edit-club-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Edit Club — HMM Super Admin' }

export default async function InterceptedEditClubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: club } = await supabase
    .from('clubs')
    .select('id, club_code, name, location, district, description, contact_email, contact_phone, is_active')
    .eq('id', id)
    .single()

  if (!club) notFound()

  return <EditClubModal club={club} />
}
