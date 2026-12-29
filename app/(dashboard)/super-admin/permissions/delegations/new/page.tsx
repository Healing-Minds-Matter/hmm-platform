import { createClient } from '@/lib/supabase/server'
import { NewDelegationPageForm } from './new-delegation-page-form'

export const metadata = { title: 'Create Delegation — HMM Super Admin' }

export default async function NewDelegationPage() {
  const supabase = await createClient()

  const { data: users } = await supabase
    .from('profiles')
    .select('id, full_name, role, club_id')
    .in('role', ['champion', 'gatekeeper'])
    .eq('is_active', true)
    .order('full_name')

  return <NewDelegationPageForm users={users ?? []} />
}
