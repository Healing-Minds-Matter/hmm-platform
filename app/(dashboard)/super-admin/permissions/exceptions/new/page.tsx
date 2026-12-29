import { createClient } from '@/lib/supabase/server'
import { inUse } from '@/lib/permissions-catalog'
import { NewExceptionPageForm } from './new-exception-page-form'

export const metadata = { title: 'Add Individual Exception — HMM Super Admin' }

// Opened directly (a link in a new tab, or a refresh): the same form as the
// sheet, in a card on the page.
export default async function NewExceptionPage() {
  const supabase = await createClient()

  const [{ data: users }, { data: permissions }, { data: roleDefaults }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, role')
      .in('role', ['champion', 'gatekeeper'])
      .eq('is_active', true)
      .order('full_name'),
    // The same catalog and labels as the Permissions screens (sheet row 60).
    supabase
      .from('permission_catalog')
      .select('key, label, category, restricted_to')
      .order('category')
      .order('display_order'),
    // Read-only, for the "Role default" hints (HMM-479); the same rows as the Role defaults tab.
    supabase.from('permissions').select('role, permission, is_enabled').in('role', ['champion', 'gatekeeper']),
  ])

  return <NewExceptionPageForm users={users ?? []} permissions={(permissions ?? []).filter(p => inUse(p.key))} roleDefaults={roleDefaults} />
}
