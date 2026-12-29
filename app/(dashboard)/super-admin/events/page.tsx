import { createClient } from '@/lib/supabase/server'
import { SaEventsPage, type SaEvent, type SaSelectedEvent } from './sa-events-page'
import { CERTIFICATION_PROGRAMME_EVENT } from './event-type'
import { parseCalendarView, viewRange } from './date-grid'
import { fromOrgWallClock, toOrgWallClock } from '@/lib/org-date'
import { EVENT_CLUBS_EMBED, eventClubIds, eventClubsLabel } from '@/lib/event-clubs'
import { orIlikeContains } from '@/lib/search-filter'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { loadEventCounts } from '@/lib/event-counts.server'
import { filterByClub, intParam, nextDaysWindow, upcomingProgrammes } from './sa-events-view'

export const metadata = { title: 'Events — HMM Super Admin' }

// Redesigned Super Admin Events page (portal redesign, Dec 2026, HMM-334).
// The view, date, filters and the open event are read from the web address
// (Story 6.1 AC4). Who may see this page is checked in middleware.ts (Super
// Admins only); saving is checked again in actions/events.ts and the database.
// The Champion portal keeps its own page, which still uses events-calendar.tsx.
export default async function EventsPage({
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

  const EVENT_COLUMNS = `id, title, type, type_description, starts_at, ends_at, venue, description, max_participants, created_by, facilitator, virtual_link, ${EVENT_CLUBS_EMBED}`

  // The days the chosen view covers (Year, Quarter, Month, Week); List has no limit.
  // Grid days are Sri Lanka days: convert their wall-clock midnights to real moments.
  const range = viewRange(view, year, month, day)
  // HMM-463: the typed text is plain text, never part of the filter itself.
  const search = orIlikeContains(['title', 'venue'], q)
  // HMM-632: read in batches, so no event past the first 1,000 is left out.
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
  const settled = <T,>(p: Promise<T>) => p.then(data => ({ data, error: null }), (error: unknown) => ({ data: null, error }))

  const window30 = nextDaysWindow(now)

  const [
    { data: clubs },
    { data: events, error: eventsError },
    // Header and type filter: every club, whatever the filters (as in the prototype). Counted by the database.
    counts,
    { data: futureProgrammes, error: programmesError },
  ] = await Promise.all([
    supabase.from('clubs').select('id, name').order('name'),
    settled(loadEvents()),
    loadEventCounts(supabase, window30),
    settled(fetchAllRows((from, to) => supabase
      .from('events')
      .select(EVENT_COLUMNS)
      .eq('type', CERTIFICATION_PROGRAMME_EVENT)
      .eq('is_cancelled', false)
      .gt('starts_at', now.toISOString())
      .order('starts_at', { ascending: true }).order('id').range(from, to))),
  ])

  const clubNameById: Record<string, string> = Object.fromEntries((clubs ?? []).map(c => [c.id, c.name]))
  const withClub = <T extends { is_all_clubs?: boolean | null; event_clubs?: { club_id: string }[] | null }>(e: T) => ({
    ...e,
    club_name: eventClubsLabel(e, clubNameById),
    club_names: e.is_all_clubs ? [] : eventClubIds(e).flatMap(id => (clubNameById[id] ? [clubNameById[id]] : [])).sort((a, b) => a.localeCompare(b)),
  })

  // Club filter: events linked to that club, plus events open to all clubs.
  const shown: SaEvent[] = filterByClub(events ?? [], clubFilter).map(withClub)

  // The right-hand card follows the club filter (not the type or the search).
  const upcoming = upcomingProgrammes(futureProgrammes ?? [], clubFilter)

  let selectedEvent: SaSelectedEvent | null = null
  if (selectedEventId) {
    const { data } = await supabase
      .from('events')
      .select(EVENT_COLUMNS)
      .eq('id', selectedEventId)
      .eq('is_cancelled', false)
      .maybeSingle()
    if (data) {
      // Everyone who registered (Super Admins see all). null = couldn't load,
      // so the panel says so instead of showing "no one" or a wrong count.
      const { data: registrants, error } = await supabase.rpc('event_registrants', { p_event_id: data.id })
      selectedEvent = { ...withClub(data), registrants: error ? null : (registrants ?? []) }
    }
  }

  return (
    <SaEventsPage
      state={{ view, year, month, day, club: clubFilter, type: typeFilter, q }}
      events={shown}
      loadFailed={!!eventsError}
      clubs={clubs ?? []}
      typeCounts={counts.typeCounts}
      totalCount={counts.total}
      next30Count={counts.inWindow}
      upcoming={programmesError ? null : { list: upcoming.list.map(withClub), total: upcoming.total }}
      selectedEvent={selectedEvent}
      selectedEventMissing={!!selectedEventId && !selectedEvent}
      nowIso={now.toISOString()}
    />
  )
}
