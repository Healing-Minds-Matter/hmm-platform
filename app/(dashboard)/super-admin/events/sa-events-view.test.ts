import { describe, expect, it } from 'vitest'
import {
  SA_VIEW_LABEL, SA_VIEW_ORDER, SA_VIEWS_COMPLETE, calendarHref, countLabel, dayPills, eventsByDay, filterByClub,
  groupClubsByDistrict, hasFilters, initials, intParam, isPast, nextDaysWindow, placesTaken, stepDate, typeMix,
  typeMixText, upcomingEmptyText, upcomingProgrammes, type CalendarState,
} from './sa-events-view'
import { CERTIFICATION_PROGRAMME_EVENT } from './event-type'

// Made-up data only.
const BASE = '/super-admin/events'
const state: CalendarState = { view: 'month', year: 2027, month: 3, day: 9, club: '', type: '', q: '' }

const ev = (id: string, o: Partial<{ type: string; starts_at: string; ends_at: string | null; is_all_clubs: boolean; event_clubs: { club_id: string }[] }> = {}) => ({
  id,
  type: o.type ?? 'workshop',
  starts_at: o.starts_at ?? '2027-03-10T04:30:00.000Z',
  ends_at: o.ends_at ?? null,
  is_all_clubs: o.is_all_clubs ?? false,
  event_clubs: o.event_clubs ?? [],
})

describe('views', () => {
  it('follows the prototype order and calls Agenda "List"', () => {
    expect(SA_VIEW_ORDER.map(v => SA_VIEW_LABEL[v])).toEqual(['Month', 'Week', 'Quarter', 'Year', 'List'])
    expect(SA_VIEWS_COMPLETE).toBe(true)
  })
})

describe('view and date in the web address', () => {
  it('leaves out the default Month view and keeps year and month', () => {
    expect(calendarHref(BASE, state)).toBe(`${BASE}?year=2027&month=3`)
  })

  it('keeps the day only for Week', () => {
    expect(calendarHref(BASE, state, { view: 'week' })).toBe(`${BASE}?view=week&year=2027&month=3&day=9`)
    expect(calendarHref(BASE, { ...state, view: 'quarter' })).toBe(`${BASE}?view=quarter&year=2027&month=3`)
  })

  it('List keeps the old "agenda" value so existing links still work', () => {
    expect(calendarHref(BASE, state, { view: 'agenda' })).toBe(`${BASE}?view=agenda&year=2027&month=3`)
  })

  it('keeps the filters and adds the open event', () => {
    const s = { ...state, club: 'club-a', type: 'workshop', q: 'hall & co' }
    const href = calendarHref(BASE, s, { event: 'ev-1' })
    const p = new URL(href, 'http://x').searchParams
    expect([p.get('club'), p.get('type'), p.get('q'), p.get('event')]).toEqual(['club-a', 'workshop', 'hall & co', 'ev-1'])
  })

  it('closing details drops only the event, so the calendar stays where it was (AC4)', () => {
    const s = { ...state, view: 'week' as const, club: 'club-a' }
    const open = calendarHref(BASE, s, { event: 'ev-1' })
    const closed = calendarHref(BASE, s)
    expect(open.replace('&event=ev-1', '')).toBe(closed)
  })

  it('clearing a filter removes it from the address', () => {
    const s = { ...state, club: 'club-a', type: 'other', q: 'x' }
    expect(calendarHref(BASE, s, { club: '', type: '', q: '' })).toBe(`${BASE}?year=2027&month=3`)
  })

  it('reads numbers safely', () => {
    expect(intParam('2027', 1, 1970, 2100)).toBe(2027)
    expect(intParam('abc', 5, 1, 12)).toBe(5)
    expect(intParam('13', 5, 1, 12)).toBe(5)
    expect(intParam(undefined, 7, 1, 31)).toBe(7)
  })

  it('steps by a week, month, quarter or year', () => {
    expect(stepDate('week', 2027, 12, 29, 1)).toEqual({ year: 2028, month: 1, day: 5 })
    expect(stepDate('month', 2027, 1, 9, -1)).toEqual({ year: 2026, month: 12, day: 1 })
    expect(stepDate('quarter', 2027, 11, 1, 1)).toEqual({ year: 2028, month: 2, day: 1 })
    expect(stepDate('year', 2027, 3, 1, -1)).toEqual({ year: 2026, month: 3, day: 1 })
  })
})

describe('filters', () => {
  const list = [
    ev('a', { event_clubs: [{ club_id: 'club-a' }] }),
    ev('b', { event_clubs: [{ club_id: 'club-b' }] }),
    ev('all', { is_all_clubs: true }),
  ]

  it('club filter keeps that club’s events and events for all clubs', () => {
    expect(filterByClub(list, 'club-a').map(e => e.id)).toEqual(['a', 'all'])
    expect(filterByClub(list, '').map(e => e.id)).toEqual(['a', 'b', 'all'])
  })

  it('knows when any filter (type, club or search) is in use', () => {
    expect(hasFilters({ club: '', type: '', q: '' })).toBe(false)
    expect(hasFilters({ club: '', type: 'workshop', q: '' })).toBe(true)
    expect(hasFilters({ club: '', type: '', q: 'hall' })).toBe(true)
    expect(hasFilters({ club: 'club-a', type: '', q: '' })).toBe(true)
  })
})

describe('"+N more" in a month day box', () => {
  it('shows 2 events and counts the rest', () => {
    expect(dayPills([1, 2, 3, 4, 5])).toEqual({ shown: [1, 2], more: 3 })
    expect(dayPills([1, 2])).toEqual({ shown: [1, 2], more: 0 })
    expect(dayPills([])).toEqual({ shown: [], more: 0 })
  })

  it('puts events on their Sri Lanka day', () => {
    // 20:00 UTC on 9 March is 01:30 on 10 March in Sri Lanka.
    const byDay = eventsByDay([ev('late', { starts_at: '2027-03-09T20:00:00.000Z' })])
    expect(Object.keys(byDay)).toEqual(['2027-03-10'])
  })
})

describe('right column: upcoming certification programmes', () => {
  const future = [
    ev('p1', { type: CERTIFICATION_PROGRAMME_EVENT, event_clubs: [{ club_id: 'club-a' }] }),
    ev('w1', { type: 'workshop', event_clubs: [{ club_id: 'club-a' }] }),
    ev('p2', { type: CERTIFICATION_PROGRAMME_EVENT, event_clubs: [{ club_id: 'club-b' }] }),
    ev('p3', { type: CERTIFICATION_PROGRAMME_EVENT, is_all_clubs: true }),
    ev('p4', { type: CERTIFICATION_PROGRAMME_EVENT, event_clubs: [{ club_id: 'club-b' }] }),
    ev('p5', { type: CERTIFICATION_PROGRAMME_EVENT, event_clubs: [{ club_id: 'club-b' }] }),
  ]

  it('lists only certification programmes, at most 4, with the full total', () => {
    const r = upcomingProgrammes(future, '')
    expect(r.list.map(e => e.id)).toEqual(['p1', 'p2', 'p3', 'p4'])
    expect(r.total).toBe(5)
  })

  it('follows the club filter', () => {
    expect(upcomingProgrammes(future, 'club-a').list.map(e => e.id)).toEqual(['p1', 'p3'])
    expect(upcomingProgrammes(future, 'club-c').list.map(e => e.id)).toEqual(['p3'])
  })

  it('is empty for a club with none, and the message names the club', () => {
    const none = upcomingProgrammes(future.filter(e => !e.is_all_clubs), 'club-c')
    expect(none).toEqual({ list: [], total: 0 })
    expect(upcomingEmptyText('Made-up Club')).toBe('No certification programmes coming up for Made-up Club.')
    expect(upcomingEmptyText(null)).toBe('No certification programmes coming up.')
  })
})

describe('places taken', () => {
  it('only with a maximum and a real registrations list', () => {
    expect(placesTaken(20, [{}, {}, {}])).toEqual({ taken: 3, max: 20, percent: 15 })
    expect(placesTaken(null, [{}, {}])).toBeNull()
    expect(placesTaken(0, [{}])).toBeNull()
    expect(placesTaken(20, null)).toBeNull()
    expect(placesTaken(20, undefined)).toBeNull()
  })

  it('caps the bar at 100%', () => {
    expect(placesTaken(2, [{}, {}, {}])?.percent).toBe(100)
  })
})

describe('quarter and year type bar', () => {
  it('counts by type in legend order, with a text for screen readers', () => {
    const mix = typeMix([{ type: 'other' }, { type: 'workshop' }, { type: 'other' }, { type: 'unknown' }])
    expect(mix.map(m => [m.type, m.count])).toEqual([['workshop', 1], ['other', 3]])
    expect(typeMixText(mix)).toBe('1 Clinical & Skills Workshop, 3 Other')
    expect(typeMixText([])).toBe('No events')
  })
})

describe('small helpers', () => {
  it('past events have finished', () => {
    const now = new Date('2027-03-10T06:00:00.000Z')
    expect(isPast({ starts_at: '2027-03-10T04:00:00.000Z', ends_at: '2027-03-10T05:00:00.000Z' }, now)).toBe(true)
    expect(isPast({ starts_at: '2027-03-10T04:00:00.000Z', ends_at: '2027-03-10T07:00:00.000Z' }, now)).toBe(false)
    expect(isPast({ starts_at: '2027-03-11T04:00:00.000Z', ends_at: null }, now)).toBe(false)
  })

  it('30-day window', () => {
    const w = nextDaysWindow(new Date('2027-03-01T00:00:00.000Z'))
    expect(w).toEqual({ from: '2027-03-01T00:00:00.000Z', to: '2027-03-31T00:00:00.000Z' })
  })

  it('groups clubs by district, no district last', () => {
    const g = groupClubsByDistrict([
      { name: 'Zeta Club', district: 'Kandy' },
      { name: 'Alpha Club', district: null },
      { name: 'Beta Club', district: 'Colombo' },
      { name: 'Aqua Club', district: 'Kandy' },
    ])
    expect(g.map(x => [x.district, x.clubs.map(c => c.name)])).toEqual([
      ['Colombo', ['Beta Club']],
      ['Kandy', ['Aqua Club', 'Zeta Club']],
      ['No district set', ['Alpha Club']],
    ])
  })

  it('labels and initials', () => {
    expect(countLabel(1)).toBe('1 event')
    expect(countLabel(3)).toBe('3 events')
    expect(initials('Test Person Name')).toBe('TN')
    expect(initials('  ')).toBe('?')
  })
})

describe('no promise that people are told (there is no notification feature)', () => {
  it('the redesigned Events files never say registered people are notified', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    const dir = 'app/(dashboard)/super-admin/events'
    const files = readdirSync(dir).filter(f => /^sa-.*\.tsx$/.test(f))
    expect(files.length).toBeGreaterThan(3)
    for (const f of files) {
      const src = readFileSync(`${dir}/${f}`, 'utf8')
      expect(src, f).not.toMatch(/sent to everyone|everyone registered is told|notif(y|ied|ication)s? (people|everyone|registered)|toast/i)
    }
  })
})

describe('address changes go through the Next router (rule of 9 Dec, fix F4)', () => {
  it('no Events file calls window.history.pushState / replaceState', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    const dir = 'app/(dashboard)/super-admin/events'
    const files = (readdirSync(dir, { recursive: true, encoding: 'utf8' }) as string[]).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))
    expect(files.length).toBeGreaterThan(5)
    for (const f of files) {
      expect(readFileSync(`${dir}/${f}`, 'utf8'), f).not.toMatch(/history\.(push|replace)State/)
    }
  })
})

describe('the New event sheet starts on Sri Lanka\'s date', () => {
  it('uses todayDateString(), not the UTC date', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('app/(dashboard)/super-admin/events/sa-event-sheet-form.tsx', 'utf8')
    expect(src).toMatch(/todayDateString\(\)/)
    expect(src).not.toMatch(/toISOString\(\)\.slice\(0, ?10\)/)
  })
})
