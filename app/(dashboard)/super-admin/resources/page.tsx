import { createClient } from '@/lib/supabase/server'
import { todayDateString } from '@/lib/org-date'
import { ResourcesList } from './resources-list'
import { resourceLink } from './resource-link'
import type { ResourceListRow } from './resource-list'

export const metadata = { title: 'Resources — HMM Super Admin' }

// Redesigned Resources page (portal redesign, Dec 2026, HMM-340; design: the
// prototype's Resources screen). Loads every resource once (Super Admin
// manages all of them; deleted ones are hidden by the database), as today's
// page did with no paging; resources-list.tsx searches, filters, orders and
// counts them. The search, type, category and sort are read from the URL
// there, with today's parameter names (q, type, category, sort).
export default async function ResourcesPage() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('resources')
    .select('id, title, type, category, status, publication_date, created_at, content_url, content_text, duration_seconds, estimated_completion')

  // The Open / Download action, as today: an external link as it is, or a
  // 1-hour signed link to the private file (resource-link.ts).
  const rows: ResourceListRow[] = await Promise.all((data ?? []).map(async r => ({
    id: r.id,
    title: r.title,
    type: r.type,
    category: r.category,
    status: r.status,
    publication_date: r.publication_date,
    created_at: r.created_at,
    content_url: r.content_url,
    has_text: !!r.content_text?.trim(),
    duration_seconds: r.duration_seconds,
    estimated_completion: r.estimated_completion,
    link: (await resourceLink(supabase, r.content_url))?.href ?? null,
  })))

  return <ResourcesList rows={rows} today={todayDateString()} loadFailed={!!error} />
}
