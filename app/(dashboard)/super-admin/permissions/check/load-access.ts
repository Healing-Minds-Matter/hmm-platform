// Loads one person's effective access for "Check a person's access"
// (portal redesign, HMM-346): the same RPC and catalog as the full breakdown
// page, grouped by module. Read only.

import type { createClient } from '@/lib/supabase/server'
import { appliesToRole, groupAccess, one, onRoleDefaults, type AccessModule, type CatalogEntry, type EffectiveInput } from '../permissions-view'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type AccessResult =
  | { kind: 'none' }
  | { kind: 'not_found' }
  | {
      kind: 'person'
      person: { id: string; name: string; role: string; club: string | null; active: boolean }
      modules: AccessModule[]
      allowed: number
      total: number
      error: boolean
    }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function loadAccess(supabase: Supabase, rawUserId: string | string[] | undefined): Promise<AccessResult> {
  const userId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId
  if (!userId) return { kind: 'none' }
  if (!UUID_RE.test(userId)) return { kind: 'not_found' }

  const { data: user } = await supabase
    .from('profiles')
    .select('id, full_name, role, is_active, club:clubs!profiles_club_id_fkey(name)')
    .eq('id', userId)
    .in('role', ['champion', 'gatekeeper'])
    .maybeSingle()
  if (!user) return { kind: 'not_found' }

  const [{ data: rows, error }, { data: catalog }] = await Promise.all([
    supabase.rpc('list_effective_permissions', { p_user_id: userId }),
    supabase.from('permission_catalog').select('key, label, category, display_order, restricted_to'),
  ])
  // HMM-557: the same permissions as the Role defaults screen, without the
  // switches that have no effect for this person's role, so the totals agree.
  const entries = (catalog ?? []) as CatalogEntry[]
  const byKey = new Map(entries.map(c => [c.key, c]))
  const list = ((rows ?? []) as EffectiveInput[]).filter(r => {
    const c = byKey.get(r.permission)
    return !!c && onRoleDefaults(c) && appliesToRole(r.permission, user.role)
  })
  return {
    kind: 'person',
    person: {
      id: user.id,
      name: user.full_name,
      role: user.role,
      club: one(user.club as { name: string } | { name: string }[] | null)?.name ?? null,
      active: user.is_active,
    },
    modules: error ? [] : groupAccess(list, entries, user.role),
    allowed: list.filter(r => r.is_enabled && !byKey.get(r.permission)?.restricted_to).length,
    total: list.length,
    error: !!error,
  }
}
