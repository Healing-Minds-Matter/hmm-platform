import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-631: when a database read fails, the dashboards and lists say
// "Couldn't load this. Please refresh." instead of showing 0 or "nothing yet".
// Each read below is forced to fail through a fake Supabase client.

const s = vi.hoisted(() => ({
  fail: new Set<string>(),   // tables whose reads come back with an error
  rows: {} as Record<string, Record<string, unknown>[]>,
  role: 'champion' as 'champion' | 'super_admin',
}))

function fakeClient() {
  const from = (table: string) => {
    let head = false
    const b: Record<string, unknown> = {}
    for (const op of ['eq', 'neq', 'in', 'is', 'order', 'gt', 'gte', 'lt', 'lte', 'limit', 'range', 'or']) b[op] = () => b
    b.select = (_c?: string, o?: { head?: boolean }) => { head = !!o?.head; return b }
    const result = () => {
      if (s.fail.has(table)) return { data: null, count: null, error: { message: `${table} read failed` } }
      const rows = s.rows[table] ?? []
      return head ? { data: null, count: rows.length, error: null } : { data: rows, count: null, error: null }
    }
    b.single = async () => { const r = result(); return { ...r, data: r.data ? r.data[0] ?? null : null } }
    b.maybeSingle = b.single
    b.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, ko)
    return b
  }
  return { from, auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) }, rpc: async () => ({ data: true, error: null }) }
}

vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/guards.server', () => ({
  requireRole: vi.fn(async (roles: string[]) => roles.includes(s.role)
    ? { ok: true, caller: { id: 'me', role: s.role, clubId: 'club-1', supabase: fakeClient() } }
    : { ok: false, reason: 'forbidden', message: 'No' }),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient() }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ ...fakeClient(), auth: { admin: { getUserById: async () => ({ data: { user: { last_sign_in_at: null } }, error: null }) } } }),
}))
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h('a', { href, ...rest }, children) }))

import { redirect } from 'next/navigation'
import { LOAD_ERROR_TEXT, dataOf, tryLoad } from '@/lib/load-error'
import { getChampionDashboardData } from '@/actions/champion-dashboard'
import { getDashboardData, getOnboardingProgress, getUpcomingEvents } from '@/actions/dashboard'
import { loadDashboardKpis } from '@/lib/dashboard-kpis.server'
import { ExpiringCard } from '@/components/dashboard/expiring-card'
import { CertTypesCard } from '@/components/dashboard/cert-types-card'
import { ActivityMapCard } from '@/components/dashboard/activity-map/activity-map-card'
import { KpiCards as SaKpiCards, OverviewHeader } from '@/components/dashboard/overview-kpis'
import { EventsWidget } from '@/components/dashboard/events-widget'
import { OnboardingWidget } from '@/components/dashboard/onboarding-widget'
import { KpiCards } from '@/components/champion-dashboard/kpi-cards'
import { GatekeepersOverview } from '@/components/champion-dashboard/gatekeepers-overview'
import { MonthlyTrendWidget } from '@/components/champion-dashboard/monthly-trend-widget'
import { OnboardingStatusWidget } from '@/components/champion-dashboard/onboarding-status-widget'
import { ClubEventsSummary } from '@/components/champion-dashboard/club-events-summary'
import { LoadErrorState } from '@/components/load-error'

const MESSAGE = 'Couldn’t load this. Please refresh.'
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const errorsIn = (html: string) => text(html).split(MESSAGE).length - 1

beforeEach(() => {
  s.fail = new Set()
  s.rows = { clubs: [{ id: 'club-1', name: 'ZZ Club', is_active: true, district: null }] }
  s.role = 'champion'
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('the shared helper', () => {
  it('has the agreed wording', () => {
    expect(LOAD_ERROR_TEXT).toBe(MESSAGE)
  })

  it('dataOf throws on a failed read and passes rows through otherwise', () => {
    expect(() => dataOf({ data: null, error: { message: 'boom' } }, 'clubs')).toThrow('Could not load clubs: boom')
    expect(dataOf({ data: [1, 2], error: null })).toEqual([1, 2])
  })

  it('tryLoad gives null for a failure, the value otherwise', async () => {
    expect(await tryLoad(async () => { throw new Error('boom') })).toBeNull()
    expect(await tryLoad(async () => 0)).toBe(0)
  })

  it('tryLoad lets Next’s redirect through', async () => {
    await expect(tryLoad(async () => redirect('/login'))).rejects.toThrow('NEXT_REDIRECT')
  })

  it('the list version reads the same', () => {
    expect(text(renderToStaticMarkup(h(LoadErrorState)))).toBe(MESSAGE)
  })
})

describe('Champion dashboard data', () => {
  it('a failed Gatekeeper count is null, not 0; the other figures still load', async () => {
    s.fail.add('profiles')
    const d = await getChampionDashboardData()
    expect(d.clubName).toBe('ZZ Club')
    expect(d.activeGatekeepers).toBeNull()
    expect(d.inactiveGatekeepers).toBeNull()
    expect(d.newGatekeepersThisMonth).toBeNull()
    expect(d.monthlyTrend).toBeNull()
    expect(d.notYetLoggedIn).toBeNull()
    expect(d.upcomingEvents).toEqual([])
  })

  it('failed event reads are null, not "no events"', async () => {
    s.fail.add('events')
    const d = await getChampionDashboardData()
    expect(d.upcomingEvents).toBeNull()
    expect(d.recentlyCompleted).toBeNull()
    expect(d.activeGatekeepers).toBe(0)
  })

  it('a failed club read blanks every figure', async () => {
    s.fail.add('clubs')
    const d = await getChampionDashboardData()
    expect([d.activeGatekeepers, d.inactiveGatekeepers, d.newGatekeepersThisMonth, d.monthlyTrend, d.notYetLoggedIn, d.upcomingEvents, d.recentlyCompleted])
      .toEqual([null, null, null, null, null, null, null])
  })
})

describe('Super Admin dashboard data', () => {
  beforeEach(() => { s.role = 'super_admin' })

  it('failed event reads are null, the onboarding figures still load', async () => {
    s.fail.add('events')
    const d = await getDashboardData()
    expect(d.upcomingEvents).toBeNull()
    expect(d.onboardingProgress).toEqual([{ club_id: 'club-1', club_name: 'ZZ Club', count: 0 }])
    expect(await getUpcomingEvents('next_7_days')).toBeNull()
  })

  it('failed Gatekeeper counts are null, not 0', async () => {
    s.fail.add('profiles')
    const d = await getDashboardData()
    expect(d.onboardingProgress).toBeNull()
    expect(d.totalActiveChampions).toBeNull()
    expect(await getOnboardingProgress('last_month')).toBeNull()
  })

  it('a failed club read blanks everything', async () => {
    s.fail.add('clubs')
    expect(await getDashboardData()).toEqual({ totalActiveChampions: null, onboardingProgress: null, onboardingMomChangePct: null, upcomingEvents: null })
  })

  it('the top figures throw rather than count 0', async () => {
    s.fail.add('clubs')
    await expect(loadDashboardKpis(fakeClient() as never)).rejects.toThrow('Could not load clubs')
  })
})

describe('Super Admin dashboard cards', () => {
  it.each([
    ['Certifications expiring', 'certificate_statuses', () => ExpiringCard()],
    ['Certifications by type', 'certification_type_statuses', () => CertTypesCard()],
    ['Gatekeeper activity across Sri Lanka', 'events', () => ActivityMapCard()],
  ])('%s: a failed read shows the error card', async (title, table, card) => {
    s.fail.add(table)
    const html = renderToStaticMarkup(await card())
    expect(text(html)).toContain(title)
    expect(errorsIn(html)).toBe(1)
  })

  it('the four figure cards each say so; the header leaves out the club count', () => {
    expect(errorsIn(renderToStaticMarkup(h(SaKpiCards, { kpis: null })))).toBe(4)
    expect(text(renderToStaticMarkup(h(OverviewHeader, { activeClubs: null })))).not.toContain('active')
  })

  it('upcoming events and onboarding by club say so instead of "nothing"', () => {
    const events = text(renderToStaticMarkup(h(EventsWidget, { initialData: null })))
    expect(events).toContain(MESSAGE)
    expect(events).not.toContain('No events scheduled')
    const onboarding = text(renderToStaticMarkup(h(OnboardingWidget, { initialData: null, initialMomChangePct: null })))
    expect(onboarding).toContain(MESSAGE)
    expect(onboarding).not.toContain('No new gatekeepers')
  })
})

describe('Champion dashboard cards', () => {
  it('each figure card that failed says so, the others still show', () => {
    const html = renderToStaticMarkup(h(KpiCards, { active: null, inactive: null, newThisMonth: 3, months: null, health: null }))
    expect(errorsIn(html)).toBe(3)
    expect(text(html)).toContain('New This Month 3')
  })

  it('the overview, trend, onboarding and event cards say so instead of 0 or "nothing yet"', () => {
    expect(errorsIn(renderToStaticMarkup(h(GatekeepersOverview, { active: null, inactive: 4 })))).toBe(1)
    expect(errorsIn(renderToStaticMarkup(h(MonthlyTrendWidget, { data: null })))).toBe(1)
    const onboarding = text(renderToStaticMarkup(h(OnboardingStatusWidget, { data: null })))
    expect(onboarding).toContain(MESSAGE)
    expect(onboarding).not.toContain('has logged in')
    const events = renderToStaticMarkup(h(ClubEventsSummary, { upcoming: null, completed: null }))
    expect(errorsIn(events)).toBe(2)
    expect(text(events)).toContain('Upcoming in Next 14 Days')
    expect(text(events)).not.toContain('(0)')
  })
})
