import { createClient } from '@/lib/supabase/server'
import { NewDelegationModal } from './new-delegation-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Create Delegation — HMM Super Admin' }

export default async function InterceptedNewDelegationPage() {
  const supabase = await createClient()

  const { data: users } = await supabase
    .from('profiles')
    .select('id, full_name, role, club_id')
    .in('role', ['champion', 'gatekeeper'])
    .eq('is_active', true)
    .order('full_name')

  return <NewDelegationModal users={users ?? []} />
}
