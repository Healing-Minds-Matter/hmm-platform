import { createClient } from '@/lib/supabase/server'
import { NewDelegationPageForm } from './new-delegation-page-form'

export const metadata = { title: 'Create Delegation — HMM Super Admin' }

export default async function NewDelegationPage() {
  const supabase = await createClient()

  // HMM-632: the pickers search people as you type; only whether anyone exists is needed here.
  const { count: peopleCount } = await supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .in('role', ['champion', 'gatekeeper'])
    .eq('is_active', true)

  return <NewDelegationPageForm hasPeople={(peopleCount ?? 0) > 0} />
}
