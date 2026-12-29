'use server'

import { requireRole } from '@/lib/auth/guards.server'
import { EVENT_CLUBS_EMBED, eventClubsLabel, isEventForClub } from '@/lib/event-clubs'
import { DEFAULT_EVENTS_FILTER, EVENTS_SHOWN, EVENT_WINDOW_DAYS, type EventsFilter } from '@/lib/dashboard-events'
import { countOf, fetchAllRows } from '@/lib/fetch-all-rows'
import { orgMonthNumber, orgMonthStart } from '@/lib/org-date'

export type BarItem = { club_id: string; club_name: string; count: number }
// Only the older per-club stacked chart (stacked-bar-widget.tsx) uses this; the
// redesigned dashboard no longer shows that chart (kept for its HMM-456 test).
export type StackedItem = { club_id: string; club_name: string; active: number; inactive: number }
export type UpcomingEvent = { id: string; title: string; club_name: string; starts_at: string; type: string; type_description?: string | null }
export type EventsData = { total: number; events: UpcomingEvent[] }
export type OnboardingFilter = 'this_month' | 'last_month' | 'this_quarter'
export type { EventsFilter } from '@/lib/dashboard-events'

export type DashboardData = {
  totalActiveChampions: number
  onboardingProgress: BarItem[]
  onboardingMomChangePct: number | null
  upcomingEvents: EventsData
}

const EMPTY: DashboardData = {
  totalActiveChampions: 0,
  onboardingProgress: [],
  onboardingMomChangePct: null,
  upcomingEvents: { total: 0, events: [] },
}

// Release step 20: these figures cover every club, so only an active Super
// Admin may ask for them (shared guard). RLS still limits what each read sees.
async function superAdminClient() {
  const guard = await requireRole(['super_admin'])
  return guard.ok ? guard.caller.supabase : null
}

type SuperAdminClient = NonNullable<Awaited<ReturnType<typeof superAdminClient>>>

// Upcoming events from `now` (until `until`, if given), read in batches so
// the total isn't cut off at 1,000 rows (HMM-632).
function loadUpcomingEvents(supabase: SuperAdminClient, now: Date, until: string | null) {
  return fetchAllRows((from, to) => {
    let q = supabase.from('events').select(`id, title, starts_at, type, type_description, ${EVENT_CLUBS_EMBED}`).gt('starts_at', now.toISOString()).eq('is_cancelled', false)
    if (until) q = q.lte('starts_at', until)
    return q.order('starts_at', { ascending: true }).order('id').range(from, to)
  })
}

// Period boundaries for an onboarding filter, plus the immediately-preceding
// period of the same length — used to compute the real "+N% vs last month"
// comparison. "Current" periods (this_month/this_quarter) run to now, not to
// the calendar period's end, since they're still in progress.
// HMM-173: months and quarters are Sri Lanka calendar months (the server runs
// on UTC, which would start them at 05:30).
function getPeriodBounds(filter: OnboardingFilter, now: Date) {
  if (filter === 'last_month') {
    const currentStart = orgMonthStart(-1, now)
    const currentEnd = orgMonthStart(0, now)
    const prevStart = orgMonthStart(-2, now)
    const prevEnd = currentStart
    return { currentStart, currentEnd, prevStart, prevEnd }
  }
  if (filter === 'this_quarter') {
    const intoQuarter = (orgMonthNumber(now) - 1) % 3
    const currentStart = orgMonthStart(-intoQuarter, now)
    const prevStart = orgMonthStart(-intoQuarter - 3, now)
    const prevEnd = currentStart
    return { currentStart, currentEnd: null, prevStart, prevEnd }
  }
  const currentStart = orgMonthStart(0, now)
  const prevStart = orgMonthStart(-1, now)
  const prevEnd = currentStart
  return { currentStart, currentEnd: null, prevStart, prevEnd }
}

// null when the prior period had zero onboardings — a percentage change from
// zero isn't a meaningful real number, so the callout is omitted rather than
// showing a fabricated/misleading value (e.g. "+∞%" or "+100%").
function momChange(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return Math.round(((current - previous) / previous) * 1000) / 10
}

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await superAdminClient()
  if (!supabase) return EMPTY

  const { data: clubs } = await supabase
    .from('clubs')
    .select('id, name')
    .eq('is_active', true)

  const activeClubs = clubs ?? []
  const clubIds = activeClubs.map(c => c.id)
  if (!clubIds.length) return EMPTY

  const nameById = Object.fromEntries(activeClubs.map(c => [c.id, c.name]))

  const now = new Date()
  const thisMonthStart = orgMonthStart(0, now).toISOString()
  const lastMonthStart = orgMonthStart(-1, now).toISOString()
  // First load of Upcoming events uses the widget's default range.
  const defaultDays = EVENT_WINDOW_DAYS[DEFAULT_EVENTS_FILTER]
  const eventsUntil = defaultDays === null ? null : new Date(now.getTime() + defaultDays * 24 * 60 * 60 * 1000).toISOString()

  // Gatekeepers per club, counted by the database: loading the rows would stop
  // at 1,000 (HMM-442).
  const gatekeepers = (clubId: string) =>
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'gatekeeper').eq('club_id', clubId)
  const [
    perClub,
    { count: champCount },
    { count: lastMonthGkCount },
    events,
  ] = await Promise.all([
    // Only "new this month" is needed: the per-club active/inactive charts were
    // removed in the redesign.
    Promise.all(clubIds.map(async clubId => ({
      clubId,
      newThisMonth: countOf(await gatekeepers(clubId).gte('created_at', thisMonthStart)),
    }))),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'champion').eq('is_active', true).in('club_id', clubIds),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'gatekeeper').in('club_id', clubIds).gte('created_at', lastMonthStart).lt('created_at', thisMonthStart),
    loadUpcomingEvents(supabase, now, eventsUntil),
  ])

  const newGkByClub: Record<string, number> = {}
  let newGkTotal = 0
  for (const c of perClub) {
    newGkByClub[c.clubId] = c.newThisMonth
    newGkTotal += c.newThisMonth
  }

  // Events for an active club, or open to all clubs.
  const eventList = events.filter(e => isEventForClub(e, clubIds))

  return {
    totalActiveChampions: champCount ?? 0,

    onboardingProgress: activeClubs
      .map(c => ({ club_id: c.id, club_name: c.name, count: newGkByClub[c.id] ?? 0 }))
      .sort((a, b) => b.count - a.count),

    onboardingMomChangePct: momChange(newGkTotal, lastMonthGkCount ?? 0),

    upcomingEvents: {
      total: eventList.length,
      events: eventList.slice(0, EVENTS_SHOWN).map(e => ({
        id: e.id,
        title: e.title,
        club_name: eventClubsLabel(e, nameById),
        starts_at: e.starts_at,
        type: e.type,
        type_description: e.type_description,
      })),
    },
  }
}

export type OnboardingProgressResult = { items: BarItem[]; momChangePct: number | null }

export async function getOnboardingProgress(filter: OnboardingFilter): Promise<OnboardingProgressResult> {
  const supabase = await superAdminClient()
  if (!supabase) return { items: [], momChangePct: null }
  const { data: clubs } = await supabase.from('clubs').select('id, name').eq('is_active', true)
  const activeClubs = clubs ?? []
  if (!activeClubs.length) return { items: [], momChangePct: null }

  const clubIds = activeClubs.map(c => c.id)
  const now = new Date()
  const { currentStart, currentEnd, prevStart, prevEnd } = getPeriodBounds(filter, now)

  // Counted per club by the database: loading the rows would stop at 1,000 (HMM-442).
  const [perClub, { count: prevCount }] = await Promise.all([
    Promise.all(clubIds.map(async clubId => {
      let query = supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'gatekeeper')
        .eq('club_id', clubId)
        .gte('created_at', currentStart.toISOString())
      if (currentEnd) query = query.lt('created_at', currentEnd.toISOString())
      return { clubId, count: countOf(await query) }
    })),
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'gatekeeper')
      .in('club_id', clubIds)
      .gte('created_at', prevStart.toISOString())
      .lt('created_at', prevEnd.toISOString()),
  ])

  const countByClub: Record<string, number> = {}
  let currentTotal = 0
  for (const c of perClub) {
    countByClub[c.clubId] = c.count
    currentTotal += c.count
  }

  return {
    items: activeClubs
      .map(c => ({ club_id: c.id, club_name: c.name, count: countByClub[c.id] ?? 0 }))
      .sort((a, b) => b.count - a.count),
    momChangePct: momChange(currentTotal, prevCount ?? 0),
  }
}

export async function getUpcomingEvents(filter: EventsFilter): Promise<EventsData> {
  const supabase = await superAdminClient()
  if (!supabase) return { total: 0, events: [] }
  const { data: clubs } = await supabase.from('clubs').select('id, name').eq('is_active', true)
  const activeClubs = clubs ?? []
  if (!activeClubs.length) return { total: 0, events: [] }

  const clubIds = activeClubs.map(c => c.id)
  const nameById = Object.fromEntries(activeClubs.map(c => [c.id, c.name]))
  const now = new Date()

  const days = EVENT_WINDOW_DAYS[filter]
  const until = days === null ? null : new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString()

  const events = await loadUpcomingEvents(supabase, now, until)
  // Events for an active club, or open to all clubs.
  const eventList = events.filter(e => isEventForClub(e, clubIds))

  return {
    total: eventList.length,
    events: eventList.slice(0, EVENTS_SHOWN).map(e => ({
      id: e.id,
      title: e.title,
      club_name: eventClubsLabel(e, nameById),
      starts_at: e.starts_at,
      type: e.type,
      type_description: e.type_description,
    })),
  }
}
