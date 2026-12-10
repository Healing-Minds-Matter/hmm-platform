import { createClient } from '@/lib/supabase/server'
import { ANNOUNCEMENT_CLUBS_EMBED, announcementClubIds } from '@/lib/announcement-clubs'
import { AnnouncementsList } from './announcements-list'
import type { AnnouncementRow } from './announcement-list'

export const metadata = { title: 'Announcements — HMM Super Admin' }

// Redesigned Announcements page (portal redesign, Dec 2026, HMM-337). Loads
// every announcement once (Super Admin manages all of them; deleted ones are
// hidden by the database); announcements-list.tsx filters, orders and counts
// them. The search, audience and status filters are read from the URL there.
export default async function AnnouncementsPage() {
  const supabase = await createClient()
  const [{ data, error }, { data: clubs }] = await Promise.all([
    supabase
      .from('announcements')
      .select(`id, title, body, publish_date, expiry_date, priority, audience, status, is_pinned, ${ANNOUNCEMENT_CLUBS_EMBED}, announcement_recipients(count)`),
    supabase.from('clubs').select('id, name'),
  ])
  const nameById = new Map((clubs ?? []).map(c => [c.id as string, c.name as string]))

  const rows: AnnouncementRow[] = (data ?? []).map(a => {
    const people = (a.announcement_recipients as unknown as { count: number }[] | null)?.[0]?.count ?? 0
    return {
      id: a.id,
      title: a.title,
      body: a.body,
      publish_date: a.publish_date,
      expiry_date: a.expiry_date,
      priority: a.priority,
      audience: a.audience,
      status: a.status,
      is_pinned: !!a.is_pinned,
      is_all_clubs: !!a.is_all_clubs,
      club_names: announcementClubIds(a).flatMap(id => (nameById.has(id) ? [nameById.get(id)!] : [])).sort((x, y) => x.localeCompare(y)),
      recipient_count: Number(people),
    }
  })

  return <AnnouncementsList rows={rows} nowIso={new Date().toISOString()} loadFailed={!!error} />
}
