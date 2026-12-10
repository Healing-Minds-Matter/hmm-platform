import { describe, expect, it } from 'vitest'
import type { CurrentCert } from '@/lib/cert-summary'
import {
  clubFigures, clubPageHref, filterEvents, filterRoster, hasStarted, pageOf, parseClubPageParams, rosterBadge,
} from '@/lib/club-page'

const cert = (holder: string, status: CurrentCert['status'], expires_on: string | null, type = 't1'): CurrentCert =>
  ({ id: `${holder}-${type}-${status}`, holder_id: holder, type_id: type, status, achieved_on: '2025-01-01', expires_on })

const person = (id: string, is_active = true) => ({ id, full_name: `Name ${id}`, email: `${id}@x.lk`, is_active })

describe('parseClubPageParams / clubPageHref', () => {
  it('reads the params the page has always used', () => {
    expect(parseClubPageParams({ tab: 'events', evQ: ' walk ', evType: 'workshop', page: '3' }))
      .toEqual({ tab: 'events', gkQ: '', evQ: 'walk', evType: 'workshop', page: 3 })
    expect(parseClubPageParams({ tab: 'nope', page: '-2' })).toEqual({ tab: 'roster', gkQ: '', evQ: '', evType: '', page: 1 })
  })

  it('builds links without defaults and resets the page on other changes', () => {
    const p = parseClubPageParams({ tab: 'events', evQ: 'walk', page: '2' })
    expect(clubPageHref('c1', p)).toBe('/super-admin/clubs/c1?tab=events&evQ=walk')
    expect(clubPageHref('c1', p, { page: 2 })).toBe('/super-admin/clubs/c1?tab=events&evQ=walk&page=2')
    expect(clubPageHref('c1', p, { tab: 'roster', evQ: '' })).toBe('/super-admin/clubs/c1')
  })
})

describe('clubFigures', () => {
  const now = new Date('2026-12-02T00:00:00Z')
  const byHolder = new Map<string, CurrentCert[]>([
    ['g1', [cert('g1', 'valid', '2027-05-01')]],
    ['g2', [cert('g2', 'expiring_soon', '2027-01-10')]],
    ['g3', [cert('g3', 'expired', '2026-01-01')]],
    ['g4', [cert('g4', 'valid', '2028-01-01')]], // inactive: not counted
    ['c1', [cert('c1', 'valid', null)]],
  ])

  it('counts active Champions and Gatekeepers, any certificate type', () => {
    const f = clubFigures({
      champions: [person('c1'), person('c2', false)],
      gatekeepers: [person('g1'), person('g2'), person('g3'), person('g4', false)],
      byHolder,
      events: [
        { id: 'e0', title: 'Past', starts_at: '2026-11-01T04:00:00Z' },
        { id: 'e1', title: 'Walk', starts_at: '2026-12-10T04:00:00Z' },
        { id: 'e2', title: 'Talk', starts_at: '2027-01-10T04:00:00Z' },
      ],
      now,
    })
    expect(f.gatekeepers).toEqual({ total: 4, active: 3, inactive: 1 })
    expect(f.champions).toEqual({ total: 2, active: 1 })
    // pool = c1, g1, g2, g3 → certified c1, g1, g2 (g2 expiring)
    expect(f.cert).toEqual({ people: 4, certified: 3, expiringSoon: 1, valid: 2, notCertified: 1, pct: 75 })
    expect(f.events.upcoming).toBe(2)
    expect(f.events.next?.title).toBe('Walk')
  })

  it('has no % when there is nobody to count', () => {
    const f = clubFigures({ champions: [], gatekeepers: [person('g9', false)], byHolder, events: [], now })
    expect(f.cert.pct).toBeNull()
    expect(f.events.next).toBeNull()
  })
})

describe('rosterBadge', () => {
  it('describes the best current certificate', () => {
    expect(rosterBadge(true, [cert('g', 'valid', '2027-03-15'), cert('g', 'valid', '2026-12-20', 't2')])).toEqual({ tone: 'ok', text: 'Valid until Mar 2027' })
    expect(rosterBadge(true, [cert('g', 'valid', null)])).toEqual({ tone: 'ok', text: 'Valid, no expiry' })
    expect(rosterBadge(true, [cert('g', 'expiring_soon', '2027-02-03')])).toEqual({ tone: 'warn', text: 'Expires 3 Feb' })
    expect(rosterBadge(true, [cert('g', 'expired', '2026-01-01')])).toEqual({ tone: 'err', text: 'Expired' })
    expect(rosterBadge(true, undefined)).toEqual({ tone: 'none', text: 'Not certified' })
    expect(rosterBadge(false, [cert('g', 'valid', '2027-03-15')])).toEqual({ tone: 'off', text: '—' })
  })

  it('never names a certification type', () => {
    const texts = [rosterBadge(true, [cert('g', 'valid', '2027-03-15', 'qpr')]).text]
    for (const t of texts) expect(t).not.toMatch(/qpr/i)
  })
})

describe('hasStarted', () => {
  it('is true from the start time on', () => {
    const now = new Date('2026-12-02T10:00:00Z')
    expect(hasStarted('2026-12-02T10:00:00Z', now)).toBe(true)
    expect(hasStarted('2026-12-02T10:00:01Z', now)).toBe(false)
  })
})

describe('filters and paging', () => {
  it('filters the roster by name or email', () => {
    const rows = [{ full_name: 'Amal Perera', email: 'amal@x.lk' }, { full_name: 'Nimali', email: 'nim@y.lk' }]
    expect(filterRoster(rows, 'PER')).toHaveLength(1)
    expect(filterRoster(rows, 'y.lk')[0].full_name).toBe('Nimali')
    expect(filterRoster(rows, '')).toHaveLength(2)
  })

  it('filters events by title or venue and type', () => {
    const rows = [
      { title: 'Walk', venue: 'Galle Face', type: 'awareness_program' },
      { title: 'Training', venue: null, type: 'workshop' },
    ]
    expect(filterEvents(rows, 'galle', '')).toHaveLength(1)
    expect(filterEvents(rows, '', 'workshop')[0].title).toBe('Training')
    expect(filterEvents(rows, 'walk', 'workshop')).toHaveLength(0)
  })

  it('pages 10 at a time and clamps the page', () => {
    const rows = Array.from({ length: 23 }, (_, i) => i)
    expect(pageOf(rows, 3)).toMatchObject({ page: 3, pages: 3, total: 23, from: 21, to: 23 })
    expect(pageOf(rows, 9).page).toBe(3)
    expect(pageOf([], 1)).toMatchObject({ page: 1, pages: 1, total: 0, from: 0, to: 0 })
  })
})
