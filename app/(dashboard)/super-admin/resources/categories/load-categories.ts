// Loads the categories manager's data (HMM-340), shared by the standalone
// /super-admin/resources/categories page and the sheet opened from the list:
// every category in display order, how many resources use each, and whether
// this user may manage them (cert_can; the actions check it again).

import { createClient } from '@/lib/supabase/server'
import type { ResourceCategory } from '@/lib/resource-categories'

export type CategoriesData = { categories: ResourceCategory[]; counts: Record<string, number>; canManage: boolean; loadFailed: boolean }

export async function loadCategoriesData(): Promise<CategoriesData> {
  const supabase = await createClient()
  const [{ data: categories, error }, { data: used }, { data: canManage }] = await Promise.all([
    supabase.from('resource_categories').select('id, name, is_active').order('display_order').order('name'),
    supabase.from('resources').select('category_id').not('category_id', 'is', null),
    supabase.rpc('cert_can', { p_permission: 'manage_resource_categories' }),
  ])
  const counts: Record<string, number> = {}
  for (const r of used ?? []) counts[r.category_id as string] = (counts[r.category_id as string] ?? 0) + 1
  return { categories: categories ?? [], counts, canManage: canManage === true, loadFailed: !!error }
}
