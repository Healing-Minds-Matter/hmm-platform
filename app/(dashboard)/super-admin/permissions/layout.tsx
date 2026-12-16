import Link from 'next/link'
import { HmmPage, PageHeader } from '@/components/hmm/page-header'
import { SavedMessageProvider } from '@/components/hmm/saved-message'
import { Icon } from '@/components/hmm/ui'
import { createClient } from '@/lib/supabase/server'
import { PermissionTabs } from './permission-tabs'
import { BTN_S, P } from './perm-ui'
import { one, tabCounts } from './permissions-view'

export const metadata = { title: 'Permissions — HMM Super Admin' }

// Portal redesign (HMM-346): one page with underline tabs and counts. Each tab
// keeps its own address (Back, refresh and links from other pages still work);
// sheets open over the page through the @modal slot.
export default async function PermissionsLayout({
  children,
  modal,
}: {
  children: React.ReactNode
  modal: React.ReactNode
}) {
  const supabase = await createClient()
  const [{ count: exceptionCount }, { data: groups }, { data: delegations }] = await Promise.all([
    supabase.from('role_overrides').select('id', { count: 'exact', head: true }),
    supabase.from('permission_groups').select('is_active'),
    supabase
      .from('role_delegations')
      .select('starts_at, ends_at, ended_early_at, ended_reason, delegator:profiles!role_delegations_delegator_id_fkey(is_active)'),
  ])
  // A count that couldn't be loaded is left off the tab rather than shown as 0.
  const counts = tabCounts({
    exceptionCount: exceptionCount ?? 0,
    groups: groups ?? [],
    delegations: (delegations ?? []).map(d => ({ ...d, delegatorActive: one(d.delegator)?.is_active ?? true })),
  })
  const shown = {
    exceptions: exceptionCount == null ? undefined : counts.exceptions,
    groups: groups ? counts.groups : undefined,
    delegations: delegations ? counts.delegations : undefined,
  }

  return (
    <HmmPage>
      <PageHeader
        section="Settings"
        title="Permissions"
        intro="Default access for Champions and Gatekeepers, plus individual exceptions."
        actions={
          <Link href="/super-admin/permissions/check" scroll={false} className={BTN_S}>
            <Icon className="h-4 w-4">{P.search}</Icon>Check a person’s access
          </Link>
        }
      />
      <PermissionTabs counts={shown} />
      {/* Here, not in a sheet, so a "saved" message outlives the sheet that closes (HMM-496). */}
      <SavedMessageProvider>
        {children}
        {modal}
      </SavedMessageProvider>
    </HmmPage>
  )
}
