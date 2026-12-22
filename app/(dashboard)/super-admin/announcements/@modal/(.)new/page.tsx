import { createClient } from '@/lib/supabase/server'
import { NewAnnouncementModal } from './new-announcement-modal'

// Same tab title as the full page (HMM-505).
export const metadata = { title: 'New Announcement — HMM Super Admin' }

export default async function InterceptedNewAnnouncementPage() {
  const supabase = await createClient()
  const { data } = await supabase.from('clubs').select('id, name').eq('is_active', true).order('name')

  return <NewAnnouncementModal clubs={data ?? []} />
}
