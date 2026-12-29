'use server'

import { requireRole, type Caller } from '@/lib/auth/guards.server'
import { createAdminClient } from '@/lib/supabase/admin'
import { EVENT_CLUBS_EMBED, isEventForClub, type WithEventClubs } from '@/lib/event-clubs'
import { countOf, fetchAllRows } from '@/lib/fetch-all-rows'
import { orgMonthRanges } from '@/lib/org-date'
import { dataOf, tryLoad } from '@/lib/load-error'

export type EventSummary = {
  id: string
  title: string
  type: string
  type_description?: string | null
  starts_at: string
  ends_at: string | null
  venue: string
  description: string | null
  max_participants: number | null
}

export type NotLoggedInGatekeeper = {
  id: string
  full_name: string
  email: string
  created_at: string
}

export type MonthlyCount = { month: string; count: number }

// HMM-631: a figure or list is null when its read failed, and the dashboard
// says so instead of showing 0 or "nothing yet".
export type ChampionDashboardData = {
  clubId: string
  clubName: string
  activeGatekeepers: number | null
  inactiveGatekeepers: number | null
  newGatekeepersThisMonth: number | null
  monthlyTrend: MonthlyCount[] | null
  notYetLoggedIn: NotLoggedInGatekeeper[] | null
  upcomingEvents: EventSummary[] | null
  recentlyCompleted: EventSummary[] | null
}

const EMPTY: ChampionDashboardData = {
  clubId: '',
  clubName: '',
  activeGatekeepers: 0,
  inactiveGatekeepers: 0,
  newGatekeepersThisMonth: 0,
  monthlyTrend: [],
  notYetLoggedIn: [],
  upcomingEvents: [],
  recentlyCompleted: [],
}

export async function getChampionDashboardData(): Promise<ChampionDashboardData> {
  // Release step 20: shared guard first (signed in, active, Champion). This
  // action reads sign-in dates with the service-role key below, so it must
  // not run for anyone else. The club comes from the database, never the request.
  const guard = await requireRole(['champion'])
  if (!guard.ok || !guard.caller.clubId) return EMPTY
  const { supabase, clubId } = guard.caller

  const { data: club, error: clubError } = await supabase
    .from('clubs')
    .select('id, name')
    .eq('id', clubId)
    .maybeSingle()

  if (clubError) {
    return {
      ...EMPTY, clubId, activeGatekeepers: null, inactiveGatekeepers: null, newGatekeepersThisMonth: null,
      monthlyTrend: null, notYetLoggedIn: null, upcomingEvents: null, recentlyCompleted: null,
    }
  }
  if (!club) return EMPTY

  const now = new Date()
  const twoWeeksOut = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
  // HMM-173: the last 6 calendar months in Sri Lanka time, oldest first;
  // the last one is "this month".
  const trendMonths = orgMonthRanges(6, now)
  const monthStart = trendMonths[trendMonths.length - 1].startIso

  const gatekeepers = () => supabase.from('profiles').select('id', { count: 'exact', head: true })
    .eq('club_id', club.id).eq('role', 'gatekeeper')
  const eventColumns = `id, title, type, type_description, starts_at, ends_at, venue, description, max_participants, ${EVENT_CLUBS_EMBED}`
  // This club's events plus events open to all clubs, without the clubs list.
  const forClub = (rows: (EventSummary & WithEventClubs)[] | null): EventSummary[] =>
    (rows ?? []).filter(e => isEventForClub(e, club.id)).map(({ event_clubs: _clubs, is_all_clubs: _all, ...e }) => e)

  // Each figure is read on its own: one failed read only blanks its own card.
  const [
    activeGatekeepers,
    inactiveGatekeepers,
    newThisMonth,
    monthlyTrend,
    notYetLoggedIn,
    upcomingEvents,
    recentlyCompleted,
  ] = await Promise.all([
    tryLoad(async () => countOf(await gatekeepers().eq('is_active', true))),
    tryLoad(async () => countOf(await gatekeepers().eq('is_active', false))),
    tryLoad(async () => countOf(await gatekeepers().gte('created_at', monthStart))),
    // New Gatekeepers in each of the last 6 months, counted by the database:
    // loading the rows would stop at 1,000 (HMM-442).
    tryLoad(() => Promise.all(trendMonths.map(async (m): Promise<MonthlyCount> => ({
      month: m.label,
      count: countOf(await gatekeepers().gte('created_at', m.startIso).lt('created_at', m.endIso)),
    })))),
    tryLoad(() => notLoggedInFor(supabase, club.id)),
    tryLoad(async () => forClub(dataOf(await supabase.from('events').select(eventColumns)
      .eq('is_cancelled', false)
      .gte('starts_at', now.toISOString()).lte('starts_at', twoWeeksOut)
      .order('starts_at', { ascending: true }), 'events'))),
    tryLoad(async () => forClub(dataOf(await supabase.from('events').select(eventColumns)
      .eq('is_cancelled', false)
      .lt('starts_at', now.toISOString()).gte('starts_at', thirtyDaysAgo)
      .order('starts_at', { ascending: false }), 'events'))),
  ])

  return {
    clubId: club.id,
    clubName: club.name,
    activeGatekeepers,
    inactiveGatekeepers,
    newGatekeepersThisMonth: newThisMonth,
    monthlyTrend,
    notYetLoggedIn,
    upcomingEvents,
    recentlyCompleted,
  }
}

// "Added but not yet logged in" (Champion dashboard requirement) — real,
// not fabricated: Supabase Auth natively tracks last_sign_in_at on every
// invited user, so this reads true never-logged-in status even though no
// Gatekeeper mobile app exists yet to log in from. A failed lookup throws.
async function notLoggedInFor(supabase: Caller['supabase'], clubId: string): Promise<NotLoggedInGatekeeper[]> {
  // Every active Gatekeeper, read in batches so nobody past 1,000 is left out.
  const gatekeeperRows = await fetchAllRows<NotLoggedInGatekeeper>((from, to) =>
    supabase.from('profiles').select('id, full_name, email, created_at')
      .eq('club_id', clubId).eq('role', 'gatekeeper').eq('is_active', true)
      .order('created_at', { ascending: false }).order('id')
      .range(from, to))
  if (!gatekeeperRows.length) return []
  const admin = createAdminClient()
  const results = await Promise.all(
    gatekeeperRows.map(async g => {
      const { data, error } = await admin.auth.admin.getUserById(g.id)
      if (error) throw new Error(`Could not read sign-in status: ${error.message}`)
      return data.user?.last_sign_in_at ? null : g
    })
  )
  return results.filter((g): g is NotLoggedInGatekeeper => g !== null)
}
