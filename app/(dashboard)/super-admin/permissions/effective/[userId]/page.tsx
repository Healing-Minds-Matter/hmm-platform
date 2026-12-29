import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ErrorState } from '@/components/hmm/list-states'
import { EffectivePermissionsTable, roleLabel, type EffectiveRow } from '../effective-permissions-table'
import { inUse, withPlainNames, type CatalogRow } from '@/lib/permissions-catalog'
import { BackLink, Pill } from '../../perm-ui'

// A person's full breakdown (portal redesign, HMM-346): every permission, the
// result and the layer that decided it, including the Delegated layer.
export default async function EffectivePermissionsPage({
  params,
}: {
  params: Promise<{ userId: string }>
}) {
  const { userId } = await params
  const supabase = await createClient()

  const { data: user } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, is_active')
    .eq('id', userId)
    .in('role', ['champion', 'gatekeeper'])
    .maybeSingle()

  if (!user) notFound()

  const [{ data: rows, error }, { data: catalog }] = await Promise.all([
    supabase.rpc('list_effective_permissions', { p_user_id: userId }),
    supabase.from('permission_catalog').select('key, label, category, display_order, restricted_to'),
  ])
  // Story 10.15: plain-English "Module: Permission" names. Done here, not in the
  // shared table, which the redesigned Champion panel on preview also uses.
  const effectiveRows = withPlainNames(((rows ?? []) as EffectiveRow[]).filter(r => inUse(r.permission)), (catalog ?? []) as CatalogRow[])

  const backHref = user.role === 'champion' ? `/super-admin/champions/${userId}` : `/super-admin/gatekeepers/${userId}`
  const backLabel = `Back to ${user.full_name}`

  return (
    <div className="flex flex-col gap-5">
      <div>
        <BackLink href={backHref}>{backLabel}</BackLink>
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <h2 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[22px] font-bold! tracking-[-0.02em]! text-hmm-ink">{user.full_name}</h2>
          <span className="text-[13.5px] text-hmm-ink-2">{roleLabel(user.role)}</span>
          {!user.is_active && <Pill tone="none">Inactive</Pill>}
        </div>
        <p className="m-0 mt-1 max-w-[70ch] text-[13.5px] text-hmm-ink-2">
          Full breakdown: for each permission, the result and the layer that decided it. An individual exception wins over a
          group setting, which wins over the role default. Delegated access is borrowed from a delegator for the delegation’s dates.
        </p>
      </div>

      {error ? (
        <div className="hmm-card hover:transform-none!">
          <ErrorState title="We couldn’t load this person’s permissions" text="Please refresh the page to try again." />
        </div>
      ) : (
        <EffectivePermissionsTable rows={effectiveRows} roleName={roleLabel(user.role)} theme="hmm" />
      )}
    </div>
  )
}
