import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { mayScheduleEvents } from '@/lib/champion/permissions.server'
import { createAdminClient } from '@/lib/supabase/admin'
import { parseCalendarView, viewRange } from '@/app/(dashboard)/super-admin/events/date-grid'
import { formatOrgTime, fromOrgWallClock, toOrgWallClock } from '@/lib/org-date'
import { EVENT_CLUBS_EMBED, canManageEvent, eventClubsLabel } from '@/lib/event-clubs'
import { orIlikeContains } from '@/lib/search-filter'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { loadEventCounts } from '@/lib/event-counts.server'
import { comingUp, filterByClub, headerLine, intParam, nextDaysWindow, notFinishedFilter } from './events-view'
import { ChampionEventsPage, type ChampionEvent, type ChampionSelectedEvent } from './events-page'

export const metadata = { title: 'Events & Calendar — HMM Champion' }

// Champion Events (Champion redesign 10): the calendar, filters and "Coming
// up". The view, date, filters and the open event are in the web address.
// Opening, scheduling, editing and cancelling work as before; the event panel
// and the New / Edit sheet have the redesigned look (redesign task 11).
export default async function ChampionEventsRoute({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; year?: string; month?: string; day?: string; club?: string; type?: string; q?: string; event?: string }>
}) {
  const sp = await searchParams
  const view = parseCalendarView(sp.view)
  const now = new Date()
  // The calendar works in Sri Lanka dates ("wall-clock" Dates, see lib/org-date.ts).
  const todayWall = toOrgWallClock(now)
  const year = intParam(sp.year, todayWall.getUTCFullYear(), 1970, 2200)
  const month = intParam(sp.month, todayWall.getUTCMonth() + 1, 1, 12)
  const day = intParam(sp.day, todayWall.getUTCDate(), 1, 31)
  const clubFilter = sp.club || ''
  const typeFilter = sp.type || ''
  const q = sp.q || ''
  const selectedEventId = sp.event || ''

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase.from('profiles').select('club_id').eq('id', user.id).single()
  if (!profile?.club_id) redirect('/champion')

  // Champions may only read their own club (RLS), but an event can be
  // linked to other clubs too — their names are needed to show it and to
  // filter by club. Only id + name, read with the admin client (the same
  // names event_details_extra already shares with Gatekeepers). Unchanged by
  // the redesign.
  const { data: clubs } = await createAdminClient().from('clubs').select('id, name').order('name')
  const clubNameById = Object.fromEntries((clubs ?? []).map(c => [c.id, c.name]))

  const EVENT_COLUMNS = `id, title, type, type_description, starts_at, ends_at, venue, description, max_participants, created_by, facilitator, virtual_link, ${EVENT_CLUBS_EMBED}`

  // Champions can see every club's events, read-only (sheet row 57, migration
  // 20261110000002); edit/cancel only on events they created for their own
  // club alone.
  // The days the chosen view covers (Year, Quarter, Month, Week); List has no limit.
  // Grid days are Sri Lanka days: convert their wall-clock midnights to real moments.
  const range = viewRange(view, year, month, day)
  // HMM-463: the typed text is plain text, never part of the filter itself.
  const search = orIlikeContains(['title', 'venue'], q)
  // HMM-632: both lists are read in batches, so no event past the first 1,000 is left out.
  const loadEvents = () => fetchAllRows((from, to) => {
    let eventsQuery = supabase
      .from('events')
      .select(EVENT_COLUMNS)
      .eq('is_cancelled', false)
    if (range) {
      eventsQuery = eventsQuery.gte('starts_at', fromOrgWallClock(range.start).toISOString()).lt('starts_at', fromOrgWallClock(range.endExclusive).toISOString())
    }
    if (typeFilter) eventsQuery = eventsQuery.eq('type', typeFilter)
    if (search) eventsQuery = eventsQuery.or(search)
    return eventsQuery.order('starts_at', { ascending: true }).order('id').range(from, to)
  })
  // "Coming up": the same type and search, from now on, whatever the view.
  const loadUpcoming = () => fetchAllRows((from, to) => {
    let upcomingQuery = supabase
      .from('events')
      .select(EVENT_COLUMNS)
      .eq('is_cancelled', false)
      .or(notFinishedFilter(now.toISOString()))
    if (typeFilter) upcomingQuery = upcomingQuery.eq('type', typeFilter)
    if (search) upcomingQuery = upcomingQuery.or(search)
    return upcomingQuery.order('starts_at', { ascending: true }).order('id').range(from, to)
  })

  const window30 = nextDaysWindow(now)
  const [events, { data: upcoming, error: upcomingError }, counts, canSchedule] = await Promise.all([
    loadEvents().catch(() => []),
    loadUpcoming().then(data => ({ data, error: null }), (error: unknown) => ({ data: null, error })),
    // Header and type filter: every club, whatever the filters. Counted by the database.
    loadEventCounts(supabase, window30),
    mayScheduleEvents(supabase),
  ])

  const withClub = <T extends Parameters<typeof eventClubsLabel>[0]>(e: T) => ({ ...e, club_name: eventClubsLabel(e, clubNameById) })

  // Club filter: events linked to that club, plus events open to all clubs.
  const shown: ChampionEvent[] = filterByClub(events, clubFilter).map(withClub)

  const soon = upcomingError ? null : comingUp(upcoming ?? [], clubFilter, now)

  let selectedEvent: ChampionSelectedEvent | null = null
  if (selectedEventId) {
    const { data } = await supabase
      .from('events')
      .select(EVENT_COLUMNS)
      .eq('id', selectedEventId)
      // A cancelled event opens nothing (as on the Super Admin page), so its
      // creator no longer gets Edit and Cancel for it.
      .eq('is_cancelled', false)
      .maybeSingle()
    // Only events they created for their own club alone (RLS enforces the same).
    if (data) {
      // …and only with the permission to schedule events (HMM-551).
      const can_manage = canSchedule && canManageEvent({ id: user.id, role: 'champion', club_id: profile.club_id }, data)
      // Sheet row 66: only people from the Champion's own club (the database
      // function returns just those).
      const { data: registrants } = await supabase.rpc('event_registrants', { p_event_id: data.id })
      selectedEvent = { ...withClub(data), can_manage, registrants: registrants ?? [], registrantsScope: 'own_club' as const }
    }
  }

  return (
    <ChampionEventsPage
      state={{ view, year, month, day, club: clubFilter, type: typeFilter, q }}
      headerLine={headerLine(counts.inWindow, formatOrgTime(now.toISOString(), { hour: 'numeric', minute: '2-digit' }))}
      events={shown}
      clubs={clubs ?? []}
      typeCounts={counts.typeCounts}
      totalCount={counts.total}
      upcoming={soon ? { list: soon.list.map(withClub), total: soon.total } : null}
      selectedEvent={selectedEvent}
      canSchedule={canSchedule}
      nowIso={now.toISOString()}
    />
  )
}
