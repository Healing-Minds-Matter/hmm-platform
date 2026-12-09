import { describe, expect, it } from 'vitest'
import {
  NO_DISTRICT, certifiedPct, clubListHref, districtOptions, filterChips, filterClubs,
  pageClubs, pageNumbers, parseClubListParams, sortClubs, withQuickView, clubPlace, type ClubListRow,
} from './club-list'

const row = (o: Partial<ClubListRow> & { id: string; name: string }): ClubListRow => ({
  club_code: null, location: '', district: null, is_active: true, created_at: '2026-01-01T00:00:00Z',
  champions: [], gatekeepers: 0, certified: 0, people: 0,
  allGatekeepers: 0, expiringSoon: 0, upcomingEvents: 0, contact_email: null, contact_phone: null, ...o,
})

const ROWS = [
  row({ id: 'a', name: 'Kandy Chapter', club_code: 'KAN-02', location: 'Kandy, Sri Lanka', district: 'Kandy', gatekeepers: 7, certified: 4, people: 8, created_at: '2026-03-01T00:00:00Z' }),
  row({ id: 'b', name: 'Galle Chapter', club_code: 'GAL-03', location: 'Galle', district: 'Galle', gatekeepers: 5, certified: 1, people: 6, created_at: '2026-05-01T00:00:00Z' }),
  row({ id: 'c', name: 'Bulk test', club_code: 'BULT1', location: 'Somewhere', gatekeepers: 0, created_at: '2026-04-01T00:00:00Z' }),
  row({ id: 'd', name: 'Old Club', club_code: 'OLD', location: 'Matara', district: 'Matara', is_active: false, gatekeepers: 9, certified: 0, people: 9, created_at: '2026-02-01T00:00:00Z' }),
]

describe('parseClubListParams', () => {
  it('defaults to all clubs, newest first, page 1', () => {
    expect(parseClubListParams({})).toEqual({ q: '', status: 'all', district: '', sort: 'newest', page: 1, view: 'table' })
  })
  it('reads the old status=inactive link as Paused', () => {
    expect(parseClubListParams({ status: 'inactive' }).status).toBe('paused')
    expect(parseClubListParams({ status: 'paused' }).status).toBe('paused')
    expect(parseClubListParams({ status: 'junk' }).status).toBe('all')
  })
  it('ignores unknown sorts and bad pages', () => {
    expect(parseClubListParams({ sort: 'x', page: '-3' })).toMatchObject({ sort: 'newest', page: 1 })
    expect(parseClubListParams({ sort: 'certified', page: '2' })).toMatchObject({ sort: 'certified', page: 2 })
  })
})

describe('filterClubs', () => {
  const ids = (p: Partial<{ q: string; status: 'all' | 'active' | 'paused'; district: string }>) =>
    filterClubs(ROWS, { q: '', status: 'all', district: '', ...p }).map(r => r.id)

  it('searches name, code, town and district, ignoring case', () => {
    expect(ids({ q: 'kandy' })).toEqual(['a'])
    expect(ids({ q: 'gal-03' })).toEqual(['b'])
    expect(ids({ q: 'somewhere' })).toEqual(['c'])
    expect(ids({ q: 'MATARA' })).toEqual(['d'])
  })
  it('filters by status', () => {
    expect(ids({ status: 'active' })).toEqual(['a', 'b', 'c'])
    expect(ids({ status: 'paused' })).toEqual(['d'])
  })
  it('filters by district, including "No district set"', () => {
    expect(ids({ district: 'Galle' })).toEqual(['b'])
    expect(ids({ district: NO_DISTRICT })).toEqual(['c'])
  })
})

describe('sortClubs', () => {
  const order = (s: Parameters<typeof sortClubs>[1]) => sortClubs(ROWS, s).map(r => r.id)
  it('newest first by default', () => expect(order('newest')).toEqual(['b', 'c', 'a', 'd']))
  it('name A–Z', () => expect(order('name')).toEqual(['c', 'b', 'a', 'd']))
  it('most gatekeepers', () => expect(order('gatekeepers')).toEqual(['d', 'a', 'b', 'c']))
  it('lowest certified %, with paused and empty clubs last', () => {
    // Galle 17%, Kandy 50%; then Bulk test (no one) and Old Club (paused), A–Z.
    expect(order('certified')).toEqual(['b', 'a', 'c', 'd'])
  })
  it('does not change the input', () => {
    sortClubs(ROWS, 'name')
    expect(ROWS.map(r => r.id)).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('certifiedPct', () => {
  it('rounds, and is null with no one to count', () => {
    expect(certifiedPct({ certified: 1, people: 3 })).toBe(33)
    expect(certifiedPct({ certified: 0, people: 0 })).toBeNull()
  })
})

describe('pageClubs / pageNumbers', () => {
  const many = Array.from({ length: 23 }, (_, i) => row({ id: String(i), name: `C${i}` }))
  it('pages 10 at a time and clamps the page', () => {
    expect(pageClubs(many, 1)).toMatchObject({ page: 1, pages: 3, total: 23, from: 1, to: 10 })
    expect(pageClubs(many, 9)).toMatchObject({ page: 3, from: 21, to: 23 })
    expect(pageClubs([], 4)).toMatchObject({ page: 1, pages: 1, total: 0, from: 0, to: 0 })
  })
  it('shows every page up to 7, otherwise gaps', () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3])
    expect(pageNumbers(5, 10)).toEqual([1, 'gap', 4, 5, 6, 'gap', 10])
    expect(pageNumbers(1, 10)).toEqual([1, 2, 'gap', 10])
  })
})

describe('districtOptions', () => {
  it('lists districts A–Z with counts, then "No district set"', () => {
    expect(districtOptions(ROWS)).toEqual([
      { value: 'Galle', label: 'Galle', count: 1 },
      { value: 'Kandy', label: 'Kandy', count: 1 },
      { value: 'Matara', label: 'Matara', count: 1 },
      { value: NO_DISTRICT, label: 'No district set', count: 1 },
    ])
  })
  it('leaves "No district set" out when every club has one', () => {
    expect(districtOptions(ROWS.filter(r => r.district)).some(o => o.value === NO_DISTRICT)).toBe(false)
  })
})

describe('clubListHref / filterChips', () => {
  const p = parseClubListParams({ q: 'gal', status: 'active', district: 'Galle', sort: 'name', page: '3' })
  it('keeps the filters, drops defaults, and goes back to page 1 on a change', () => {
    expect(clubListHref(parseClubListParams({}))).toBe('/super-admin/clubs')
    expect(clubListHref(p, { sort: 'gatekeepers' })).toBe('/super-admin/clubs?q=gal&status=active&district=Galle&sort=gatekeepers')
    expect(clubListHref(p, { page: 2 })).toBe('/super-admin/clubs?q=gal&status=active&district=Galle&sort=name&page=2')
  })
  it('makes one chip per filter, each removing only itself', () => {
    expect(filterChips(p)).toEqual([
      { key: 'q', label: '“gal”', href: '/super-admin/clubs?status=active&district=Galle&sort=name' },
      { key: 'status', label: 'Active', href: '/super-admin/clubs?q=gal&district=Galle&sort=name' },
      { key: 'district', label: 'Galle', href: '/super-admin/clubs?q=gal&status=active&sort=name' },
    ])
    expect(filterChips(parseClubListParams({ district: NO_DISTRICT }))[0].label).toBe('No district set')
  })
})

describe('card view', () => {
  it('reads view=cards and anything else as the table', () => {
    expect(parseClubListParams({ view: 'cards' }).view).toBe('cards')
    expect(parseClubListParams({ view: 'grid' }).view).toBe('table')
  })
  it('keeps the card view in links, and leaves the default table out', () => {
    const p = parseClubListParams({ view: 'cards', status: 'active' })
    expect(clubListHref(p)).toBe('/super-admin/clubs?status=active&view=cards')
    expect(clubListHref(p, { view: 'table' })).toBe('/super-admin/clubs?status=active')
    expect(clubListHref(parseClubListParams({ page: '3' }), { view: 'cards', page: 3 })).toBe('/super-admin/clubs?page=3&view=cards')
  })
})

describe('withQuickView', () => {
  it('adds and removes the open club, keeping the other params', () => {
    expect(withQuickView('/super-admin/clubs', 'abc')).toBe('/super-admin/clubs?club=abc')
    expect(withQuickView('/super-admin/clubs?status=active', 'abc')).toBe('/super-admin/clubs?status=active&club=abc')
    expect(withQuickView('/super-admin/clubs?status=active&club=abc', null)).toBe('/super-admin/clubs?status=active')
    expect(withQuickView('/super-admin/clubs?club=abc', null)).toBe('/super-admin/clubs')
  })
  it('builds from the router\'s pathname and query, even an empty one (HMM-481)', () => {
    expect(withQuickView('/super-admin/clubs?', 'a')).toBe('/super-admin/clubs?club=a')
    expect(withQuickView('/super-admin/clubs?', null)).toBe('/super-admin/clubs')
    expect(withQuickView(`/super-admin/clubs?${new URLSearchParams('q=zz&club=a')}`, 'b')).toBe('/super-admin/clubs?q=zz&club=b')
    expect(withQuickView(`/super-admin/clubs?${new URLSearchParams('q=zz+club&club=a')}`, null)).toBe('/super-admin/clubs?q=zz+club')
  })
  it('filter links never carry the open club', () => {
    expect(clubListHref(parseClubListParams({ q: 'x' }))).not.toContain('club=')
  })
})

describe('clubPlace', () => {
  it('names the district and its province', () => {
    expect(clubPlace('Kalutara')).toBe('Kalutara, Western Province')
    expect(clubPlace('Nuwara Eliya')).toBe('Nuwara Eliya, Central Province')
  })
  it('handles the Maldives and clubs with no district', () => {
    expect(clubPlace('Maldives')).toBe('Maldives')
    expect(clubPlace(null)).toBeNull()
  })
})
