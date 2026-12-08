import { createClient } from '@/lib/supabase/server'
import { StandaloneAnnouncementSheet } from '../standalone-sheet'

export const metadata = { title: 'New Announcement — HMM Super Admin' }

export default async function NewAnnouncementPage() {
  const supabase = await createClient()
  const { data } = await supabase.from('clubs').select('id, name').eq('is_active', true).order('name')

  return <StandaloneAnnouncementSheet clubs={data ?? []} />
}
