import { loginPath } from '@/lib/login-redirect.server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ANNOUNCEMENT_CLUBS_EMBED, announcementClubIds } from '@/lib/announcement-clubs'
import { AnnouncementsList } from './announcements-list'
import type { ChampionAnnouncement } from './announcement-list'

export const metadata = { title: 'Announcements — HMM Champion' }

// Champion Announcements (Champion redesign 12): the list with search,
// audience and status filters, the message panel, and the Pinned and Coming
// up cards, all built from what this query returns.
export default async function ChampionAnnouncementsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  // RLS ("announcements: champion read") scopes this to published, active
  // announcements meant for them plus their own club's announcements.
  // HMM-564: someone else's draft or scheduled announcement is not theirs to
  // read until it goes live, even when it is addressed to their club. The
  // database rule says the same once migration 20261228000000 is applied;
  // this filter keeps the page right until then.
  const nowIso = new Date().toISOString()
  const { data: announcements, error: announcementsError } = await supabase
    .from('announcements')
    // announcement_recipients(count): the database only lets a Champion count
    // the people on their own announcements, so it is used for those only.
    .select(`id, title, body, publish_date, expiry_date, priority, audience, status, created_by, is_pinned, ${ANNOUNCEMENT_CLUBS_EMBED}, announcement_recipients(count)`)
    .or(`created_by.eq.${user.id},and(status.eq.published,publish_date.lte.${nowIso})`)
    // Sheet row 16: newest first, id breaks ties so paging is stable.
    .order('created_at', { ascending: false })
    .order('id')

  // Champions may only read their own club (RLS), but an announcement can be
  // for several clubs — names only, read with the admin client. Unchanged by
  // the redesign.
  const [{ data: clubs, error: clubsError }, { data: canPublish }, { data: canDelete }, { data: me }] = await Promise.all([
    createAdminClient().from('clubs').select('id, name'),
    // Sheet row 61: what this Champion's permissions allow.
    supabase.rpc('cert_can', { p_permission: 'publish_club_announcements' }),
    supabase.rpc('cert_can', { p_permission: 'delete_announcements' }),
    supabase.from('profiles').select('club_id').eq('id', user.id).maybeSingle(),
  ])
  const myClubId = (me?.club_id as string | null) ?? null
  const nameById = new Map((clubs ?? []).map(c => [c.id as string, c.name as string]))

  const rows: ChampionAnnouncement[] = (announcements ?? []).map(a => {
    const own = a.created_by === user.id
    // HMM-W2: after a move to another club, their old club's announcements
    // are read-only (save_announcement refuses them too).
    const clubIds = announcementClubIds(a)
    const ownClubOnly = !!myClubId && clubIds.every(id => id === myClubId)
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
      // Only the authoring Champion may edit/delete their own club's
      // announcement — matches "announcements: champion update/delete own"
      // RLS exactly, so a second Champion sharing the same club sees this
      // one read-only, and platform-wide Super-Admin-authored ones are
      // always read-only here too.
      canManage: own && ownClubOnly && canPublish === true,
      // Delete (redesign 13): their own, with delete_announcements, as the
      // delete action and soft_delete_announcement() require. Publishing is
      // no longer needed for it.
      canDelete: own && canDelete === true,
      recipient_count: own ? Number(people) : null,
    }
  })

  // HMM-631: a failed read shows the error, not "No announcements yet".
  return <AnnouncementsList rows={rows} nowIso={nowIso} canPublish={canPublish === true} loadFailed={!!(announcementsError || clubsError)} />
}
