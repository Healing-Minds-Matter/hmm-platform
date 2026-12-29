import { createClient } from '@/lib/supabase/server'
import { inUse } from '@/lib/permissions-catalog'
import { NewExceptionModal } from './new-exception-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Add Individual Exception — HMM Super Admin' }

export default async function InterceptedNewExceptionPage() {
  const supabase = await createClient()

  // HMM-632: the picker searches people as you type; only whether anyone exists is needed here.
  const { count: peopleCount } = await supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .in('role', ['champion', 'gatekeeper'])
    .eq('is_active', true)

  const { data: permissions } = await supabase
    .from('permission_catalog')
    .select('key, label, category, restricted_to')
    .order('category')
    .order('display_order')

  // Read-only, for the "Role default" hints (HMM-479); the same rows as the Role defaults tab.
  const { data: roleDefaults } = await supabase
    .from('permissions')
    .select('role, permission, is_enabled')
    .in('role', ['champion', 'gatekeeper'])

  return <NewExceptionModal hasPeople={(peopleCount ?? 0) > 0} permissions={(permissions ?? []).filter(p => inUse(p.key))} roleDefaults={roleDefaults} />
}
