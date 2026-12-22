import { createClient } from '@/lib/supabase/server'
import { NewChampionModal } from './new-champion-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Create Champion — HMM Super Admin' }

export default async function InterceptedNewChampionPage() {
  const supabase = await createClient()
  const { data: clubs } = await supabase
    .from('clubs')
    .select('id, name')
    .eq('is_active', true)
    .order('name')

  return <NewChampionModal clubs={clubs ?? []} />
}
