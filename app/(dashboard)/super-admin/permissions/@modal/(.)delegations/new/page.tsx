import { createClient } from '@/lib/supabase/server'
import { NewDelegationModal } from './new-delegation-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Create Delegation — HMM Super Admin' }

export default async function InterceptedNewDelegationPage() {
  const supabase = await createClient()

  // HMM-632: the pickers search people as you type; only whether anyone exists is needed here.
  const { count: peopleCount } = await supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .in('role', ['champion', 'gatekeeper'])
    .eq('is_active', true)

  return <NewDelegationModal hasPeople={(peopleCount ?? 0) > 0} />
}
