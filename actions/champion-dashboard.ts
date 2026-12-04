'use server'

import { requireRole } from '@/lib/auth/guards.server'
import { createAdminClient } from '@/lib/supabase/admin'
import { EVENT_CLUBS_EMBED, isEventForClub, type WithEventClubs } from '@/lib/event-clubs'
import { countOf, fetchAllRows } from '@/lib/fetch-all-rows'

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
  notYetLoggedIn: NotLoggedInGatekeeper[]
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
  // Release step 20: shared guard first (signed in, active, Champion). This
  // action reads sign-in dates with the service-role key below, so it must
  // not run for anyone else. The club comes from the database, never the request.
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
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  const twoWeeksOut = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
  // The last 6 calendar months, oldest first.
  const trendMonths = Array.from({ length: 6 }, (_, k) => {
    const i = 5 - k
    return { start: new Date(now.getFullYear(), now.getMonth() - i, 1), end: new Date(now.getFullYear(), now.getMonth() - i + 1, 1) }
  })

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
        .gte('created_at', m.start.toISOString()).lt('created_at', m.end.toISOString())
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
    month: m.start.toLocaleDateString('en-US', { month: 'short' }),
    count: trendCounts[i],
  }))

  // "Added but not yet logged in" (Champion dashboard requirement) — real,
  // not fabricated: Supabase Auth natively tracks last_sign_in_at on every
  // invited user, so this reads true never-logged-in status even though no
  // Gatekeeper mobile app exists yet to log in from.
  let notYetLoggedIn: NotLoggedInGatekeeper[] = []
  if (gatekeeperRows.length > 0) {
    const admin = createAdminClient()
    const results = await Promise.all(
      gatekeeperRows.map(async g => {
        const { data } = await admin.auth.admin.getUserById(g.id)
        return data.user?.last_sign_in_at ? null : g
      })
    )
    notYetLoggedIn = results.filter((g): g is NotLoggedInGatekeeper => g !== null)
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
