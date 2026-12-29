// @vitest-environment jsdom
// Champion Events (Champion redesign 10): the calendar in Sri Lanka days,
// "Coming up", filters and views in the web address with router.replace, and
// opening / scheduling / editing exactly as before. Redesign 11: the event
// panel and the New / Edit sheet (same rules, actions and wording), and a
// cancelled event opened by ?event=<id> opens nothing.
import { readFileSync, readdirSync } from 'node:fs'
import { createElement as h, type ReactElement } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  VIEWS_COMPLETE, calendarHref, comingUp, eventsByDay, headerLine, inMonth, intParam, isPast, notFinishedFilter, stepDate,
  type CalendarState,
} from './events-view'

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), back: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => '/champion/events',
  useSearchParams: () => new URLSearchParams(),
  redirect: (to: string) => { throw new Error(`redirect ${to}`) },
}))
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
}))
vi.mock('server-only', () => ({}))
vi.mock('@/actions/events', () => ({ cancelEventAction: vi.fn(), createEventAction: vi.fn(), updateEventAction: vi.fn() }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/champion/login' }))

// ── A fake Supabase that records every query ────────────────────────────────
type Call = [string, ...unknown[]]
const db = vi.hoisted(() => ({
  queries: [] as { client: string; table: string; calls: Call[] }[],
  rpcs: [] as string[],
  events: [] as object[],
  single: null as object | null,
  maySchedule: true,
}))
function client(name: string) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) },
    rpc: async (fn: string) => { db.rpcs.push(fn); if (fn === 'cert_can') return { data: db.maySchedule, error: null }; return { data: [{ user_id: 'g1', full_name: 'ZZ Own Gatekeeper', role: 'gatekeeper', club_name: 'Mine', registered_at: '2026-12-01T00:00:00Z' }], error: null } },
    from(table: string) {
      const q = { client: name, table, calls: [] as Call[] }
      db.queries.push(q)
      const b: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'gte', 'lt', 'or', 'order']) b[m] = (...a: unknown[]) => { q.calls.push([m, ...a]); return b }
      // HMM-632: lists are read in batches; this fake has a single batch.
      let from = 0
      b.range = (f: number, t: number) => { q.calls.push(['range', f, t]); from = f; return b }
      b.single = async () => ({ data: { club_id: 'mine' }, error: null })
      b.maybeSingle = async () => ({ data: db.single, error: null })
      b.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: table === 'clubs' ? [{ id: 'mine', name: 'Mine' }, { id: 'other', name: 'Other' }] : from ? [] : db.events, count: db.events.length, error: null }).then(ok)
      return b
    },
  }
}
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client('user') }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => client('admin') }))

const DIR = 'app/(dashboard)/champion/events'
const S: CalendarState = { view: 'month', year: 2026, month: 12, day: 18, club: '', type: '', q: '' }
type Ev = { id: string; title: string; type: string; starts_at: string; ends_at: string | null; venue: string; description: null; max_participants: null; facilitator: null; virtual_link: null; created_by: string; is_all_clubs: boolean; event_clubs: { club_id: string }[]; club_name: string }
const ev = (id: string, starts_at: string, over: Partial<Ev> = {}): Ev => ({
  id, title: `ZZ ${id}`, type: 'workshop', starts_at, ends_at: null, venue: 'Hall', description: null, max_participants: null,
  facilitator: null, virtual_link: null, created_by: 'someone', is_all_clubs: false, event_clubs: [{ club_id: 'mine' }], club_name: 'Mine', ...over,
})

describe('Sri Lanka days', () => {
  // 23:30 on 31 Dec and 00:15 on 1 Jan in Sri Lanka are both 31 Dec in UTC.
  const lateDec = ev('late', '2026-12-31T18:00:00Z')
  const earlyJan = ev('early', '2026-12-31T18:45:00Z')

  it('an event goes on its Sri Lanka day and month', () => {
    expect(Object.keys(eventsByDay([lateDec, earlyJan]))).toEqual(['2026-12-31', '2027-01-01'])
    expect(inMonth([lateDec, earlyJan], 2026, 12).map(e => e.id)).toEqual(['late'])
    expect(inMonth([lateDec, earlyJan], 2027, 1).map(e => e.id)).toEqual(['early'])
  })

  it('moving by week, month, quarter and year', () => {
    expect(stepDate('week', 2026, 12, 31, 1)).toEqual({ year: 2027, month: 1, day: 7 })
    expect(stepDate('month', 2026, 12, 18, 1)).toEqual({ year: 2027, month: 1, day: 1 })
    expect(stepDate('quarter', 2026, 1, 1, -1)).toEqual({ year: 2025, month: 10, day: 1 })
    expect(stepDate('year', 2026, 6, 1, 1)).toEqual({ year: 2027, month: 6, day: 1 })
  })
})

describe('the web address', () => {
  it('the same addresses as before; List keeps view=agenda', () => {
    expect(calendarHref(S)).toBe('/champion/events?year=2026&month=12')
    expect(calendarHref(S, { event: 'e1' })).toBe('/champion/events?year=2026&month=12&event=e1')
    expect(calendarHref({ ...S, view: 'week', club: 'c', type: 'workshop', q: 'hall' })).toBe('/champion/events?view=week&year=2026&month=12&day=18&club=c&type=workshop&q=hall')
    expect(calendarHref(S, { view: 'agenda' })).toBe('/champion/events?view=agenda&year=2026&month=12')
    expect(VIEWS_COMPLETE).toBe(true)
  })
  it('nonsense numbers fall back', () => {
    expect(intParam('abc', 12, 1, 12)).toBe(12)
    expect(intParam('13', 12, 1, 12)).toBe(12)
    expect(intParam('3', 12, 1, 12)).toBe(3)
  })
})

describe('Coming up and the header', () => {
  const now = new Date('2026-12-18T08:30:00Z') // 14:00 in Sri Lanka
  const rows = [
    ev('finished', '2026-12-18T04:00:00Z', { ends_at: '2026-12-18T06:00:00Z' }),
    ev('running', '2026-12-18T08:00:00Z', { ends_at: '2026-12-18T09:00:00Z', event_clubs: [{ club_id: 'other' }] }),
    ev('all', '2026-12-18T14:30:00Z', { is_all_clubs: true, event_clubs: [] }),
    ev('later', '2026-12-20T04:00:00Z'),
    ev('soon', '2026-12-19T04:00:00Z'),
    ev('far', '2027-01-20T04:00:00Z'),
  ]
  it('the next 4 that haven’t finished, soonest first, from every club', () => {
    expect(comingUp(rows, '', now)).toEqual({ list: [rows[1], rows[2], rows[4], rows[3]], total: 5 })
  })
  it('follows the club filter (all-club events always match)', () => {
    expect(comingUp(rows, 'other', now).list.map(e => e.id)).toEqual(['running', 'all'])
  })
  it('the query rule matches: ends later, or starts later when it has no end', () => {
    expect(notFinishedFilter('2026-12-18T08:30:00.000Z')).toBe('ends_at.gte."2026-12-18T08:30:00.000Z",and(ends_at.is.null,starts_at.gte."2026-12-18T08:30:00.000Z")')
    expect(isPast({ starts_at: '2026-12-18T08:00:00Z', ends_at: null }, now)).toBe(true)
  })
  it('header line', () => {
    expect(headerLine(6, '10:30 AM')).toBe('Next 30 days · 6 events · Updated 10:30 AM')
    expect(headerLine(1, '10:30 AM')).toBe('Next 30 days · 1 event · Updated 10:30 AM')
    expect(headerLine(null, '10:30 AM')).toBe('Updated 10:30 AM')
  })
})

describe('loading (the Champion’s own session, plus the one club-names read as before)', () => {
  beforeEach(() => { db.queries = []; db.rpcs = []; db.events = []; db.single = null; db.maySchedule = true })
  const load = async (sp: Record<string, string>) => {
    const { default: Page } = await import('./page')
    return (await Page({ searchParams: Promise.resolve(sp) })) as ReactElement<Record<string, unknown>>
  }
  const eventQueries = () => db.queries.filter(q => q.table === 'events')

  it('the admin client reads only club id and name, exactly as before', async () => {
    await load({ year: '2027', month: '1' })
    const admin = db.queries.filter(q => q.client === 'admin')
    expect(admin).toEqual([{ client: 'admin', table: 'clubs', calls: [['select', 'id, name'], ['order', 'name']] }])
    // Calendar, Coming up, then (HMM-632) the counts: all events, one per type (4) and the next 30 days.
    expect(db.queries.filter(q => q.client === 'user').map(q => q.table)).toEqual(['profiles', ...Array(8).fill('events')])
  })

  it('month and week edges are Sri Lanka midnights', async () => {
    await load({ year: '2027', month: '1' })
    // January 2027's grid: Sunday 27 Dec to Saturday 6 Feb, Sri Lanka time.
    expect(eventQueries()[0].calls).toEqual(expect.arrayContaining([['eq', 'is_cancelled', false], ['gte', 'starts_at', '2026-12-26T18:30:00.000Z'], ['lt', 'starts_at', '2027-02-06T18:30:00.000Z']]))
    db.queries = []
    await load({ view: 'week', year: '2027', month: '1', day: '1' })
    expect(eventQueries()[0].calls).toEqual(expect.arrayContaining([['gte', 'starts_at', '2026-12-26T18:30:00.000Z'], ['lt', 'starts_at', '2027-01-02T18:30:00.000Z']]))
  })

  it('Coming up uses the same type and search, from now on, whatever the view', async () => {
    await load({ year: '2026', month: '1', type: 'workshop', q: 'hall' })
    const [calendar, upcoming] = eventQueries() // built in this order; the count queries follow
    for (const q of [calendar, upcoming]) expect(q.calls).toEqual(expect.arrayContaining([['eq', 'type', 'workshop'], ['or', 'title.ilike."%hall%",venue.ilike."%hall%"']]))
    expect(upcoming.calls.find(c => c[0] === 'or' && String(c[1]).startsWith('ends_at.gte.'))).toBeTruthy()
    expect(upcoming.calls.some(c => c[0] === 'gte' || c[0] === 'lt')).toBe(false)
  })

  it('an open event: Edit only when canManageEvent says so; registrants from the club function', async () => {
    db.single = ev('mine', '2026-12-20T04:00:00Z', { created_by: 'me' })
    const page = await load({ event: 'mine' })
    expect(page.props.selectedEvent).toMatchObject({ id: 'mine', can_manage: true, registrantsScope: 'own_club', club_name: 'Mine' })
    expect(db.rpcs).toEqual(['cert_can', 'event_registrants'])
    db.single = ev('theirs', '2026-12-20T04:00:00Z', { created_by: 'me', event_clubs: [{ club_id: 'mine' }, { club_id: 'other' }] })
    expect((await load({ event: 'theirs' })).props.selectedEvent).toMatchObject({ can_manage: false, club_name: 'Mine, Other' })
  })

  it('without the permission to schedule events, their own event is view-only too (HMM-551)', async () => {
    db.maySchedule = false
    db.single = ev('mine', '2026-12-20T04:00:00Z', { created_by: 'me' })
    const page = await load({ event: 'mine' })
    expect(page.props.selectedEvent).toMatchObject({ id: 'mine', can_manage: false })
    expect(page.props.canSchedule).toBe(false)
  })

  it('a cancelled event opened by ?event=<id> opens nothing (no Edit or Cancel), as on the Super Admin page', async () => {
    db.single = ev('mine', '2026-12-20T04:00:00Z', { created_by: 'me' })
    await load({ event: 'mine' })
    const opened = eventQueries().find(q => q.calls.some(c => c[0] === 'eq' && c[1] === 'id'))!
    expect(opened.calls).toEqual(expect.arrayContaining([['eq', 'id', 'mine'], ['eq', 'is_cancelled', false]]))
  })

  it('odd values in the address fall back to today', async () => {
    const page = await load({ month: 'abc', year: 'x' })
    expect(page.props.state).toMatchObject({ view: 'month' })
    expect(Number.isFinite((page.props.state as CalendarState).month)).toBe(true)
  })

  it('no registration counts, no other admin use, Super Admin code only where it was before', () => {
    const files = readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.includes('@modal') && !f.includes('[id]') && !f.startsWith('new'))
    for (const f of files) {
      const src = readFileSync(`${DIR}/${f}`, 'utf8')
      expect(src, f).not.toMatch(/event_registration_counts|SERVICE_ROLE|SERVICE_KEY/)
      const sa = [...src.matchAll(/from\s+['"]@\/app\/\(dashboard\)\/super-admin\/events\/([^'"]+)['"]/g)].map(m => m[1])
      expect(sa.every(m => ['date-grid', 'event-type', 'event-detail-panel', 'edit-event-form'].includes(m)), `${f}: ${sa}`).toBe(true)
      expect((src.match(/createAdminClient\(\)/g) ?? []).length, f).toBe(f === 'page.tsx' ? 1 : 0)
    }
  })
})

describe('the page', () => {
  const now = '2026-12-18T08:30:00.000Z'
  const events = [
    ev('a', '2026-12-18T12:30:00Z', { title: 'ZZ Evening talk', ends_at: '2026-12-18T14:00:00Z', type: 'awareness_program' }),
    ev('b', '2026-12-22T03:30:00Z', { title: 'ZZ First aid course', type: 'qpr_session', is_all_clubs: true, event_clubs: [], club_name: 'All clubs' }),
  ]
  const show = async (over: Record<string, unknown> = {}) => {
    const { ChampionEventsPage } = await import('./events-page')
    return render(h(ChampionEventsPage, {
      state: S, headerLine: 'Next 30 days · 2 events · Updated 2:00 pm', events, clubs: [{ id: 'mine', name: 'Mine' }, { id: 'other', name: 'Other' }],
      typeCounts: { workshop: 1 }, totalCount: 2, upcoming: { list: events, total: 5 }, selectedEvent: null, canSchedule: true, nowIso: now, ...over,
    } as never))
  }
  beforeEach(() => { nav.replace.mockClear(); nav.push.mockClear() })
  afterEach(cleanup)

  it('header, note and Schedule New Event as before', async () => {
    await show()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Events')
    expect(screen.getByText('Next 30 days · 2 events · Updated 2:00 pm')).toBeTruthy()
    expect(screen.getByText('You see events from every club. You can change only events you created for your own club.')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /Schedule New Event/ }).map(a => a.getAttribute('href'))).toEqual(['/champion/events/new'])
  })

  it('without the permission to schedule events: no button, and the note doesn’t offer changes (HMM-551)', async () => {
    await show({ canSchedule: false })
    expect(screen.queryByRole('link', { name: /Schedule New Event/ })).toBeNull()
    expect(screen.getByText('You see events from every club.')).toBeTruthy()
  })

  it('views, period and filters replace the address without scrolling', async () => {
    await show()
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Week' })) })
    expect(nav.replace).toHaveBeenLastCalledWith('/champion/events?view=week&year=2026&month=12&day=18', { scroll: false })
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Next' })) })
    expect(nav.replace).toHaveBeenLastCalledWith('/champion/events?year=2027&month=1', { scroll: false })
    expect(nav.push).not.toHaveBeenCalled()
  })

  it('events open by the same links as before; Coming up lists them with their clubs', async () => {
    await show()
    const card = screen.getByRole('heading', { name: 'Coming up' }).closest('section')!
    const rows = within(card).getAllByRole('link')
    expect(rows.map(a => a.getAttribute('href'))).toEqual(['/champion/events?year=2026&month=12&event=a', '/champion/events?year=2026&month=12&event=b'])
    expect(rows[1].textContent).toContain('All clubs')
    act(() => { fireEvent.click(within(card).getByRole('button', { name: /View all/ })) })
    expect(nav.replace).toHaveBeenLastCalledWith('/champion/events?view=agenda&year=2026&month=12', { scroll: false })
  })

  it('List: Previous, Next and Today are hidden (not just invisible), so the heading starts at the left', async () => {
    await show({ state: { ...S, view: 'agenda' } })
    for (const name of ['Previous', 'Next', 'Today']) {
      const cls = screen.getByRole('button', { name, hidden: true }).className.split(' ')
      expect(cls.some(c => c === 'hidden' || c === 'hidden!'), name).toBe(true)
    }
    expect(screen.getByRole('button', { name: 'Today', hidden: true }).className.split(' ')).toContain('hidden!')
  })

  it('the Type menu starts with "All event types", as in the prototype', async () => {
    const { container } = await show()
    expect(container.textContent).toContain('All event types')
    expect(container.textContent).not.toContain('All Event Types')
  })

  it('Month: each event shows its short start time in Sri Lanka time, as in the prototype', async () => {
    await show()
    const pill = screen.getAllByRole('link', { name: /ZZ Evening talk/ }).find(a => a.getAttribute('title') === 'ZZ Evening talk')!
    expect(pill.textContent).toBe('6 pmZZ Evening talk')
  })

  it('List: the date column stays pinned at every width, not only below 1024px (QA gap, 1280px)', async () => {
    await show({ state: { ...S, view: 'agenda' } })
    const box = screen.getByRole('table').parentElement!
    for (const c of ['[&_tr>*:first-child]:sticky', '[&_tr>*:first-child]:left-0', '[&_tbody_tr>*:first-child]:bg-hmm-surface!', '[&_tbody_tr:hover>*:first-child]:bg-hmm-subtle!']) {
      expect(box.className.split(' ')).toContain(c)
    }
    expect(screen.getAllByRole('row')).toHaveLength(3)
  })

  it('List: the live empty wording, and no Schedule button there', async () => {
    await show({ state: { ...S, view: 'agenda', q: 'zz' }, events: [] })
    expect(screen.getByText('No events match your filters.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /Schedule New Event/ })).toHaveLength(1)
  })

  it('the event panel as before: Edit only when the Champion may change it', async () => {
    const sel = { ...events[0], registrants: [], registrantsScope: 'own_club' as const }
    await show({ selectedEvent: { ...sel, can_manage: true } })
    expect(screen.getByRole('link', { name: /Edit Event/ }).getAttribute('href')).toBe('/champion/events/a/edit')
    expect(screen.getByText('No one from your club has registered yet.')).toBeTruthy()
    cleanup()
    await show({ selectedEvent: { ...sel, can_manage: false } })
    expect(screen.queryByRole('link', { name: /Edit Event/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Cancel Event/ })).toBeNull()
    // QA gap (prototype): events they can't change say "View only".
    expect(screen.getByText('View only')).toBeTruthy()
    cleanup()
    await show({ selectedEvent: { ...sel, can_manage: true } })
    expect(screen.queryByText('View only')).toBeNull()
  })
})

describe('the event panel, and New / Edit (redesign 11)', () => {
  const now = '2026-12-18T08:30:00.000Z'
  const base = ev('a', '2026-12-18T12:30:00Z', { title: 'ZZ Evening talk', ends_at: '2026-12-18T14:00:00Z', facilitator: 'ZZ Host' as never })
  const selected = { ...base, registrants: [{ user_id: 'g1', full_name: 'ZZ Own Gatekeeper', role: 'gatekeeper', club_name: 'Mine', registered_at: '2026-12-01T04:00:00Z' }], registrantsScope: 'own_club' as const }
  const show = async (sel: object) => {
    const { ChampionEventsPage } = await import('./events-page')
    return render(h(ChampionEventsPage, {
      state: S, headerLine: '', events: [], clubs: [], typeCounts: {}, totalCount: 0, upcoming: null, selectedEvent: sel, canSchedule: true, nowIso: now,
    } as never))
  }
  beforeEach(() => { nav.push.mockClear() })
  afterEach(cleanup)

  it('today’s wording in the side panel; Close goes back to the same calendar position', async () => {
    await show({ ...selected, can_manage: false })
    const panel = screen.getByRole('dialog', { name: 'ZZ Evening talk' })
    for (const t of ['Date & Time', 'Venue', 'Clubs', 'Facilitator', 'Maximum Participants', 'Not specified', 'Registrations (1) — people from your club', 'ZZ Own Gatekeeper', 'ZZ Host'])
      expect(within(panel).getByText(t)).toBeTruthy()
    expect(within(panel).getByText(/^Friday, (December 18, 2026|18 December 2026)/)).toBeTruthy()
    act(() => { fireEvent.click(within(panel).getAllByRole('button', { name: 'Close' })[1]) })
    expect(nav.push).toHaveBeenLastCalledWith('/champion/events?year=2026&month=12', { scroll: false })
  })

  it('Registrations: "n / max" and a bar only when a maximum is set (prototype)', async () => {
    await show({ ...selected, max_participants: 20, can_manage: false })
    const panel = screen.getByRole('dialog', { name: 'ZZ Evening talk' })
    expect(within(panel).getByText('Registrations (1) — people from your club')).toBeTruthy()
    expect([...panel.querySelectorAll('span')].some(e => e.textContent === 'Registered from your club: 1 / 20')).toBe(true)
    expect((panel.querySelector('[aria-hidden="true"] > i') as HTMLElement).style.width).toBe('5%')
    cleanup()
    await show({ ...selected, can_manage: false })
    expect(screen.getByRole('dialog', { name: 'ZZ Evening talk' }).textContent).not.toContain('Registered from your club')
  })

  it('Link: a web address opens in a new tab; other text stays text (prototype)', async () => {
    await show({ ...selected, virtual_link: 'https://example.com/zz-meet', can_manage: false })
    const a = screen.getByRole('link', { name: /example\.com\/zz-meet/ })
    expect([a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')]).toEqual(['https://example.com/zz-meet', '_blank', 'noopener noreferrer'])
    cleanup()
    await show({ ...selected, virtual_link: 'javascript:alert(1)', can_manage: false })
    expect(screen.queryByRole('link', { name: /alert/ })).toBeNull()
    expect(screen.getByText('javascript:alert(1)')).toBeTruthy()
  })

  it('Cancel Event asks first, sends the same action and shows its message when it fails', async () => {
    const { cancelEventAction } = await import('@/actions/events')
    const cancel = vi.mocked(cancelEventAction)
    cancel.mockResolvedValueOnce({ error: 'ZZ refused by the server' } as never)
    await show({ ...selected, can_manage: true })
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Cancel Event' })) })
    const ask = screen.getByRole('alertdialog', { name: 'Cancel this event?' })
    expect(within(ask).getByText('It disappears from the calendar for everyone.')).toBeTruthy()
    await act(async () => { fireEvent.click(within(ask).getByRole('button', { name: 'Yes, Cancel Event' })) })
    expect((cancel.mock.calls[0][1] as FormData).get('event_id')).toBe('a')
    expect(within(ask).getByText('ZZ refused by the server')).toBeTruthy()
    expect(nav.push).not.toHaveBeenCalled()
    cancel.mockResolvedValueOnce({ success: true } as never)
    await act(async () => { fireEvent.click(within(ask).getByRole('button', { name: 'Yes, Cancel Event' })) })
    expect(nav.push).toHaveBeenLastCalledWith('/champion/events?year=2026&month=12', { scroll: false })
  })

  it('the sheet: today’s headings, labels and field names; the club is their own, read-only', async () => {
    const { ChampionEventSheetModal } = await import('./event-sheet')
    render(h(ChampionEventSheetModal, { ownClub: { id: 'mine', name: 'ZZ Practice Club' } }))
    const sheet = screen.getByRole('dialog', { name: 'Schedule New Event' })
    const form = sheet.querySelector('form')!
    const names = new Set([...form.querySelectorAll('[name]')].map(e => e.getAttribute('name')))
    for (const n of ['type', 'title', 'event_date', 'start_time', 'end_time', 'facilitator', 'venue', 'virtual_link', 'max_participants', 'description', 'club_scope', 'club_ids']) expect(names.has(n), n).toBe(true)
    expect(new FormData(form).getAll('club_ids')).toEqual(['mine'])
    expect(new FormData(form).get('club_scope')).toBe('selected')
    expect(within(sheet).getByText('ZZ Practice Club')).toBeTruthy()
    expect(within(sheet).getByText('Your club')).toBeTruthy()
    expect(within(sheet).queryByRole('switch')).toBeNull()
    for (const l of ['Event Title', 'Event Date', 'Start Time', 'End Time', 'Primary Facilitator', 'Venue / Location', 'Link', 'Maximum Participants', 'Description & Objectives'])
      expect(within(sheet).getByLabelText(new RegExp('^' + l.replace(/[/&]/g, m => '\\' + m))), l).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: /Schedule Event/ })).toBeTruthy()
    cleanup()
    render(h(ChampionEventSheetModal, { ownClub: { id: 'mine', name: 'ZZ Practice Club' }, event: {
      id: 'a', title: 'ZZ Evening talk', type: 'workshop', type_description: '', event_date: '2026-12-18', start_time: '18:00', end_time: '',
      venue: 'Hall', facilitator: 'ZZ Host', virtual_link: '', max_participants: '', description: '', is_all_clubs: false, club_ids: ['mine'],
    } }))
    const edit = screen.getByRole('dialog', { name: 'Edit Event' })
    expect((edit.querySelector('[name=event_id]') as HTMLInputElement).value).toBe('a')
    expect(within(edit).getByRole('button', { name: /Save Changes/ })).toBeTruthy()
  })

  it('the same routes and loaders as before, now showing the Champion sheet', () => {
    const read = (f: string) => readFileSync(`${DIR}/${f}`, 'utf8')
    for (const f of ['new/page.tsx', '[id]/edit/page.tsx', '@modal/(.)new/page.tsx', '@modal/(.)[id]/edit/page.tsx']) {
      const src = read(f)
      expect(src, f).toMatch(/ChampionEventSheet(Modal|Standalone)/)
      expect(src, f).not.toMatch(/create-event-form|edit-event-form|edit-event-modal|createAdminClient/)
    }
    for (const f of ['[id]/edit/page.tsx', '@modal/(.)[id]/edit/page.tsx']) expect(read(f), f).toMatch(/loadEventForEdit\(id, user\.id\)[\s\S]*notFound\(\)/)
    expect(read('events-page.tsx')).not.toMatch(/EventDetailPanel/)
  })
})
