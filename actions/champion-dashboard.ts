'use server'

import { requireRole, type Caller } from '@/lib/auth/guards.server'
import { EVENT_CLUBS_EMBED, isEventForClub, type WithEventClubs } from '@/lib/event-clubs'
import { ROW_BATCH, countOf, fetchAllRows } from '@/lib/fetch-all-rows'
import { orgMonthRanges } from '@/lib/org-date'
import { notLoggedIn, type ClubSignInStatus } from '@/lib/champion/dashboard'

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

export type ChampionDashboardData = {
  clubId: string
  clubName: string
  activeGatekeepers: number
  inactiveGatekeepers: number
  newGatekeepersThisMonth: number
  monthlyTrend: MonthlyCount[]
  /** null when the sign-in status couldn't be read (the card says so). */
  notYetLoggedIn: NotLoggedInGatekeeper[] | null
  upcomingEvents: EventSummary[]
  recentlyCompleted: EventSummary[]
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
  // Release step 20: shared guard first (signed in, active, Champion). The
  // club comes from the database, never the request.
  const guard = await requireRole(['champion'])
  if (!guard.ok || !guard.caller.clubId) return EMPTY
  const { supabase, clubId } = guard.caller

  const { data: club } = await supabase
    .from('clubs')
    .select('id, name')
    .eq('id', clubId)
    .single()

  if (!club) return EMPTY

  const now = new Date()
  const twoWeeksOut = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
  // HMM-173: the last 6 calendar months in Sri Lanka time, oldest first;
  // the last one is "this month".
  const trendMonths = orgMonthRanges(6, now)
  const monthStart = trendMonths[trendMonths.length - 1].startIso

  const [
    { count: activeGatekeepers },
    { count: inactiveGatekeepers },
    { count: newThisMonth },
    trendCounts,
    gatekeeperRows,
    { data: upcomingRows },
    { data: completedRows },
  ] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true })
      .eq('club_id', club.id).eq('role', 'gatekeeper').eq('is_active', true),
    supabase.from('profiles').select('id', { count: 'exact', head: true })
      .eq('club_id', club.id).eq('role', 'gatekeeper').eq('is_active', false),
    supabase.from('profiles').select('id', { count: 'exact', head: true })
      .eq('club_id', club.id).eq('role', 'gatekeeper').gte('created_at', monthStart),
    // New Gatekeepers in each of the last 6 months, counted by the database:
    // loading the rows would stop at 1,000 (HMM-442).
    Promise.all(trendMonths.map(m =>
      supabase.from('profiles').select('id', { count: 'exact', head: true })
        .eq('club_id', club.id).eq('role', 'gatekeeper')
        .gte('created_at', m.startIso).lt('created_at', m.endIso)
        .then(countOf))),
    // Every active Gatekeeper, read in batches so nobody past 1,000 is left out.
    fetchAllRows<NotLoggedInGatekeeper>((from, to) =>
      supabase.from('profiles').select('id, full_name, email, created_at')
        .eq('club_id', club.id).eq('role', 'gatekeeper').eq('is_active', true)
        .order('created_at', { ascending: false }).order('id')
        .range(from, to)),
    supabase.from('events').select(`id, title, type, type_description, starts_at, ends_at, venue, description, max_participants, ${EVENT_CLUBS_EMBED}`)
      .eq('is_cancelled', false)
      .gte('starts_at', now.toISOString()).lte('starts_at', twoWeeksOut)
      .order('starts_at', { ascending: true }),
    supabase.from('events').select(`id, title, type, type_description, starts_at, ends_at, venue, description, max_participants, ${EVENT_CLUBS_EMBED}`)
      .eq('is_cancelled', false)
      .lt('starts_at', now.toISOString()).gte('starts_at', thirtyDaysAgo)
      .order('starts_at', { ascending: false }),
  ])

  // This club's events plus events open to all clubs, without the clubs list.
  const forClub = (rows: (EventSummary & WithEventClubs)[] | null): EventSummary[] =>
    (rows ?? []).filter(e => isEventForClub(e, club.id)).map(({ event_clubs: _clubs, is_all_clubs: _all, ...e }) => e)

  const monthBuckets: MonthlyCount[] = trendMonths.map((m, i) => ({
    month: m.label,
    count: trendCounts[i],
  }))

  // "Added but not yet logged in" (Champion dashboard requirement) — real,
  // not fabricated: Supabase Auth natively tracks last_sign_in_at on every
  // invited user, so this reads true never-logged-in status even though no
  // Gatekeeper mobile app exists yet to log in from.
  // HMM-633: one read for the whole club (club_sign_in_status(), with the
  // Champion's own session) instead of one service-role lookup per
  // Gatekeeper. A failed read is null, never "not logged in".
  let notYetLoggedIn: NotLoggedInGatekeeper[] | null = []
  if (gatekeeperRows.length > 0) {
    try {
      notYetLoggedIn = notLoggedIn(gatekeeperRows, await readSignIns(supabase, club.id))
    } catch (e) {
      console.error('[champion-dashboard] sign-in status:', e instanceof Error ? e.message : e)
      notYetLoggedIn = null
    }
  }

  return {
    clubId: club.id,
    clubName: club.name,
    activeGatekeepers: activeGatekeepers ?? 0,
    inactiveGatekeepers: inactiveGatekeepers ?? 0,
    newGatekeepersThisMonth: newThisMonth ?? 0,
    monthlyTrend: monthBuckets,
    notYetLoggedIn,
    upcomingEvents: forClub(upcomingRows),
    recentlyCompleted: forClub(completedRows),
  }
}

// The club's sign-in status (club_sign_in_status(), HMM-633): one request,
// unless the club has more members than the server sends at once (1,000,
// HMM-442); then the rest in further pages. A failed read throws.
async function readSignIns(supabase: Caller['supabase'], clubId: string): Promise<ClubSignInStatus[]> {
  const all: ClubSignInStatus[] = []
  for (;;) {
    const { data, error } = await supabase.rpc('club_sign_in_status', { p_club_id: clubId })
      .order('member_id').range(all.length, all.length + ROW_BATCH - 1)
    if (error) throw new Error(`Could not read sign-in status: ${error.message}`)
    const rows = (data ?? []) as ClubSignInStatus[]
    all.push(...rows)
    if (rows.length < ROW_BATCH) return all
  }
}
