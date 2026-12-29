import 'server-only'
// HMM-632: people pickers search on the server as you type, instead of
// loading everyone in one request (Supabase stops at 1,000 rows, so people
// past that could never be picked). Matches the typed text anywhere in the
// name or email; at most PEOPLE_SEARCH_LIMIT people, by name.

import type { SupabaseClient } from '@supabase/supabase-js'
import { orIlikeContains } from '@/lib/search-filter'
import { PEOPLE_SEARCH_LIMIT, type PickerPerson } from '@/lib/permission-form-view'

export async function searchActivePeople(db: SupabaseClient, query: string, scope: {
  /** Only these roles (default: Champions and Gatekeepers). */
  roles?: string[]
  /** Only people in these clubs. */
  clubIds?: string[]
  /** Leave these people out. */
  excludeIds?: string[]
  limit?: number
} = {}): Promise<PickerPerson[]> {
  const limit = scope.limit ?? PEOPLE_SEARCH_LIMIT
  let q = db
    .from('profiles')
    .select('id, full_name, role, club_id')
    .in('role', scope.roles ?? ['champion', 'gatekeeper'])
    .eq('is_active', true)
  if (scope.clubIds) q = q.in('club_id', scope.clubIds)
  const exclude = (scope.excludeIds ?? []).filter(Boolean)
  if (exclude.length) q = q.not('id', 'in', `(${exclude.join(',')})`)
  const search = orIlikeContains(['full_name', 'email'], query.slice(0, 100))
  if (search) q = q.or(search)
  const { data, error } = await q.order('full_name').order('id').limit(limit)
  if (error) throw new Error('Couldn’t search people.')
  return (data ?? []) as PickerPerson[]
}
