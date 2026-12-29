'use server'

import { requireRole } from '@/lib/auth/guards.server'
import { EVENT_CLUBS_EMBED, eventClubsLabel, isEventForClub } from '@/lib/event-clubs'
import { DEFAULT_EVENTS_FILTER, EVENTS_SHOWN, EVENT_WINDOW_DAYS, type EventsFilter } from '@/lib/dashboard-events'
import { countOf } from '@/lib/fetch-all-rows'
import { orgMonthNumber, orgMonthStart } from '@/lib/org-date'
import { dataOf, tryLoad } from '@/lib/load-error'

export type BarItem = { club_id: string; club_name: string; count: number }
// Only the older per-club stacked chart (stacked-bar-widget.tsx) uses this; the
// redesigned dashboard no longer shows that chart (kept for its HMM-456 test).
export type StackedItem = { club_id: string; club_name: string; active: number; inactive: number }
export type UpcomingEvent = { id: string; title: string; club_name: string; starts_at: string; type: string; type_description?: string | null }
export type EventsData = { total: number; events: UpcomingEvent[] }
export type OnboardingFilter = 'this_month' | 'last_month' | 'this_quarter'
export type { EventsFilter } from '@/lib/dashboard-events'

// HMM-631: null = couldn't be read; the widget says so instead of showing 0.
export type DashboardData = {
  totalActiveChampions: number | null
  onboardingProgress: BarItem[] | null
  onboardingMomChangePct: number | null
  upcomingEvents: EventsData | null
}

const EMPTY: DashboardData = {
  totalActiveChampions: 0,
  onboardingProgress: [],
  onboardingMomChangePct: null,
  upcomingEvents: { total: 0, events: [] },
}

export type OnboardingProgressResult = { items: BarItem[]; momChangePct: number | null }

// Release step 20: these figures cover every club, so only an active Super
// Admin may ask for them (shared guard). RLS still limits what each read sees.
async function superAdminClient() {
  const guard = await requireRole(['super_admin'])
  return guard.ok ? guard.caller.supabase : null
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

type Client = NonNullable<Awaited<ReturnType<typeof superAdminClient>>>
type Club = { id: string; name: string }

// The reads below throw when the database read fails (HMM-631), so a failed
// read is shown as an error, never as 0 or "No events".
async function activeClubsOf(supabase: Client): Promise<Club[]> {
  return dataOf(await supabase.from('clubs').select('id, name').eq('is_active', true), 'clubs') ?? []
}

// New Gatekeepers per active club in the period, with the change against the
// period before. Counted per club by the database: loading the rows would stop
// at 1,000 (HMM-442).
async function onboardingFor(supabase: Client, activeClubs: Club[], filter: OnboardingFilter): Promise<OnboardingProgressResult> {
  if (!activeClubs.length) return { items: [], momChangePct: null }
  const clubIds = activeClubs.map(c => c.id)
  const { currentStart, currentEnd, prevStart, prevEnd } = getPeriodBounds(filter, new Date())

  const [perClub, prevCount] = await Promise.all([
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
      .lt('created_at', prevEnd.toISOString())
      .then(countOf),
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
    momChangePct: momChange(currentTotal, prevCount),
  }
}

// Upcoming events (not cancelled) for an active club or open to all clubs.
async function eventsFor(supabase: Client, activeClubs: Club[], filter: EventsFilter): Promise<EventsData> {
  if (!activeClubs.length) return { total: 0, events: [] }
  const clubIds = activeClubs.map(c => c.id)
  const nameById = Object.fromEntries(activeClubs.map(c => [c.id, c.name]))
  const now = new Date()

  let query = supabase
    .from('events')
    .select(`id, title, starts_at, type, type_description, ${EVENT_CLUBS_EMBED}`)
    .gt('starts_at', now.toISOString())
    .eq('is_cancelled', false)
    .order('starts_at', { ascending: true })

  const days = EVENT_WINDOW_DAYS[filter]
  if (days !== null) {
    const end = new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
    query = query.lte('starts_at', end.toISOString())
  }

  const events = dataOf(await query, 'events') ?? []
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

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await superAdminClient()
  if (!supabase) return EMPTY

  const activeClubs = await tryLoad(() => activeClubsOf(supabase))
  if (!activeClubs) return { totalActiveChampions: null, onboardingProgress: null, onboardingMomChangePct: null, upcomingEvents: null }
  const clubIds = activeClubs.map(c => c.id)

  // First load of each widget uses its default range (This month; Upcoming
  // events' default).
  const [champions, onboarding, upcomingEvents] = await Promise.all([
    tryLoad(async () => clubIds.length
      ? countOf(await supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'champion').eq('is_active', true).in('club_id', clubIds))
      : 0),
    tryLoad(() => onboardingFor(supabase, activeClubs, 'this_month')),
    tryLoad(() => eventsFor(supabase, activeClubs, DEFAULT_EVENTS_FILTER)),
  ])

  return {
    totalActiveChampions: champions,
    onboardingProgress: onboarding?.items ?? null,
    onboardingMomChangePct: onboarding?.momChangePct ?? null,
    upcomingEvents,
  }
}

/** null when it couldn't be read (the widget says so). */
export async function getOnboardingProgress(filter: OnboardingFilter): Promise<OnboardingProgressResult | null> {
  const supabase = await superAdminClient()
  if (!supabase) return { items: [], momChangePct: null }
  return tryLoad(async () => onboardingFor(supabase, await activeClubsOf(supabase), filter))
}

/** null when it couldn't be read (the widget says so). */
export async function getUpcomingEvents(filter: EventsFilter): Promise<EventsData | null> {
  const supabase = await superAdminClient()
  if (!supabase) return { total: 0, events: [] }
  return tryLoad(async () => eventsFor(supabase, await activeClubsOf(supabase), filter))
}
