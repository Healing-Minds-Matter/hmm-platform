// Loads a champion's effective permissions for the redesigned Permissions
// panel (full page and side sheet), with plain-English "Module: Permission"
// names (Story 10.15, HMM-474), the same way the effective-access page does
// (permissions/effective/[userId]/page.tsx). Done here, not in the shared
// table, so the table keeps showing whatever rows it is given.

import { type EffectiveRow } from '@/app/(dashboard)/super-admin/permissions/effective/effective-permissions-table'
import { inUse, withPlainNames, type CatalogRow } from '@/lib/permissions-catalog'

export const PERMISSIONS_LOAD_ERROR = 'This person’s permissions couldn’t be loaded. Please refresh the page and try again.'

type Result<T> = { data: T | null; error: unknown }

/** Just the two reads this loader needs, so it can be tested without a database. */
export interface PermissionsReader {
  rpc(fn: 'list_effective_permissions', args: { p_user_id: string }): PromiseLike<Result<unknown>>
  from(table: 'permission_catalog'): { select(columns: string): PromiseLike<Result<unknown>> }
}

export async function loadChampionPermissions(
  supabase: PermissionsReader,
  championId: string,
): Promise<{ rows: EffectiveRow[]; error?: string }> {
  const [{ data: rows, error }, { data: catalog }] = await Promise.all([
    supabase.rpc('list_effective_permissions', { p_user_id: championId }),
    supabase.from('permission_catalog').select('key, label, category, display_order, restricted_to'),
  ])
  // If the catalog can't be read, rows keep their codes rather than vanish.
  const named = withPlainNames(((rows ?? []) as EffectiveRow[]).filter(r => inUse(r.permission)), (catalog ?? []) as CatalogRow[])
  return error ? { rows: named, error: PERMISSIONS_LOAD_ERROR } : { rows: named }
}
