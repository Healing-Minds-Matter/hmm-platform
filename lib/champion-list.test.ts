import { describe, expect, it } from 'vitest'
import {
  NO_CLUB, clubCertifiedPct, withChampionQuickView, championDisplayName, championFilterChips, championListHref, clubOptions, filterChampions,
  pageChampions, parseChampionListParams, type ChampionListParams, type ChampionListRow,
} from './champion-list'
import type { CurrentCert } from './cert-summary'

const cert = (holder: string, type: string, status: CurrentCert['status']): CurrentCert =>
  ({ id: `${holder}-${type}`, holder_id: holder, type_id: type, status, achieved_on: '2026-01-01', expires_on: '2027-01-01' })

const club = (id: string, name: string, is_active = true) => ({ id, name, district: 'Colombo', is_active })

const row = (o: Partial<ChampionListRow> & { id: string }): ChampionListRow => ({
  full_name: `Person ${o.id}`, email: `${o.id}@example.org`, phone: null, title: null, is_active: true,
  deactivation_reason: null, created_at: '2026-01-01T00:00:00Z', club: club('c1', 'Alpha'), gatekeepers: 0, certs: [],
  clubGatekeepers: 0, clubCertified: 0, clubPeople: 0, ...o,
})

const base = parseChampionListParams({})

describe('parseChampionListParams', () => {
  it('defaults', () => {
    expect(base).toEqual({ q: '', status: 'all', club: '', cert: '', cstatus: '', page: 1 })
  })
  it('keeps the old URL keys and drops unknown values', () => {
    expect(parseChampionListParams({ q: ' ann ', status: 'inactive', club: 'c2', cert: 't1', cstatus: 'expired', page: '3' }))
      .toEqual({ q: 'ann', status: 'inactive', club: 'c2', cert: 't1', cstatus: 'expired', page: 3 })
    expect(parseChampionListParams({ status: 'paused', cstatus: 'bogus', page: '-2' }))
      .toMatchObject({ status: 'all', cstatus: '', page: 1 })
  })
  it('ignores a status with No certifications', () => {
    expect(parseChampionListParams({ cert: 'none', cstatus: 'valid' }).cstatus).toBe('')
  })
})

describe('filterChampions', () => {
  const rows = [
    row({ id: 'a', full_name: 'Anne Silva', email: 'anne@x.org', created_at: '2026-03-01T00:00:00Z', certs: [cert('a', 't1', 'valid')] }),
    row({ id: 'b', full_name: 'Ben Perera', email: 'ben@club.lk', created_at: '2026-05-01T00:00:00Z', is_active: false, club: club('c2', 'Beta') }),
    row({ id: 'c', full_name: 'Chamari', email: 'c@x.org', created_at: '2026-05-01T00:00:00Z', club: null, certs: [cert('c', 't2', 'expired')] }),
  ]
  const run = (p: Partial<ChampionListParams>) => filterChampions(rows, { ...base, ...p }).map(r => r.id)

  it('is newest first, id breaking ties', () => expect(run({})).toEqual(['b', 'c', 'a']))
  it('searches name or email, any case', () => {
    expect(run({ q: 'ANNE' })).toEqual(['a'])
    expect(run({ q: 'club.lk' })).toEqual(['b'])
  })
  it('filters by status', () => {
    expect(run({ status: 'active' })).toEqual(['c', 'a'])
    expect(run({ status: 'inactive' })).toEqual(['b'])
  })
  it('filters by club, or no club', () => {
    expect(run({ club: 'c2' })).toEqual(['b'])
    expect(run({ club: NO_CLUB })).toEqual(['c'])
  })
  it('filters by certification and status (Story 10.12 Sc01)', () => {
    expect(run({ cert: 't1' })).toEqual(['a'])
    expect(run({ cert: 'none' })).toEqual(['b'])
    expect(run({ cstatus: 'expired' })).toEqual(['c'])
    expect(run({ cert: 't1', cstatus: 'expired' })).toEqual([])
  })
})

describe('pageChampions', () => {
  const rows = Array.from({ length: 23 }, (_, i) => row({ id: String(i) }))
  it('pages by 10 and clamps', () => {
    expect(pageChampions(rows, 3)).toMatchObject({ page: 3, pages: 3, total: 23, from: 21, to: 23 })
    expect(pageChampions(rows, 9).page).toBe(3)
    expect(pageChampions([], 2)).toMatchObject({ page: 1, pages: 1, total: 0, from: 0, to: 0 })
  })
})

describe('clubOptions', () => {
  it('lists every club A–Z with its Champions, then No club when needed', () => {
    const rows = [row({ id: 'a' }), row({ id: 'b' }), row({ id: 'c', club: null })]
    expect(clubOptions([{ id: 'c2', name: 'Beta' }, { id: 'c1', name: 'Alpha' }], rows)).toEqual([
      { value: 'c1', label: 'Alpha', count: 2 },
      { value: 'c2', label: 'Beta', count: 0 },
      { value: NO_CLUB, label: 'No club assigned', count: 1 },
    ])
  })
})

describe('championListHref and chips', () => {
  const p = parseChampionListParams({ q: 'ann', status: 'active', club: 'c1', cert: 't1', cstatus: 'valid', page: '2' })
  it('builds the URL, back to page 1 on a change', () => {
    expect(championListHref(base)).toBe('/super-admin/champions')
    expect(championListHref(p, { status: 'all' })).toBe('/super-admin/champions?q=ann&club=c1&cert=t1&cstatus=valid')
    expect(championListHref(p, { page: 4 })).toContain('page=4')
    expect(championListHref(p, { cert: 'none' })).toBe('/super-admin/champions?q=ann&status=active&club=c1&cert=none')
  })
  it('one chip per filter, each removing only itself', () => {
    const chips = championFilterChips(p, [{ id: 'c1', name: 'Alpha' }], [{ id: 't1', name: 'Mental Health First Aid' }])
    expect(chips.map(c => c.label)).toEqual(['“ann”', 'Active', 'Alpha', 'Mental Health First Aid', 'Valid'])
    expect(chips.find(c => c.key === 'club')!.href).toBe('/super-admin/champions?q=ann&status=active&cert=t1&cstatus=valid')
  })
})

it('championDisplayName', () => {
  expect(championDisplayName('Marcus Chen', 'MSW')).toBe('Marcus Chen, MSW')
  expect(championDisplayName('Marcus Chen', null)).toBe('Marcus Chen')
})

describe('quick view helpers', () => {
  it('adds and removes champion=<id>, keeping the filters', () => {
    expect(withChampionQuickView('/super-admin/champions?club=c1&page=2', 'x')).toBe('/super-admin/champions?club=c1&page=2&champion=x')
    expect(withChampionQuickView('/super-admin/champions?champion=x&club=c1', null)).toBe('/super-admin/champions?club=c1')
    expect(withChampionQuickView('/super-admin/champions?champion=x', null)).toBe('/super-admin/champions')
  })
  it('builds from the router\'s pathname and query, even an empty one (HMM-481)', () => {
    expect(withChampionQuickView('/super-admin/champions?', 'a')).toBe('/super-admin/champions?champion=a')
    expect(withChampionQuickView('/super-admin/champions?', null)).toBe('/super-admin/champions')
    expect(withChampionQuickView(`/super-admin/champions?${new URLSearchParams('q=zz&champion=a')}`, 'b')).toBe('/super-admin/champions?q=zz&champion=b')
    expect(withChampionQuickView(`/super-admin/champions?${new URLSearchParams('q=zz+club&champion=a')}`, null)).toBe('/super-admin/champions?q=zz+club')
  })
  it('club certified % needs a club and someone to count', () => {
    expect(clubCertifiedPct(row({ id: 'a', clubCertified: 2, clubPeople: 3 }))).toBe(67)
    expect(clubCertifiedPct(row({ id: 'a', clubPeople: 0 }))).toBeNull()
    expect(clubCertifiedPct(row({ id: 'a', club: null, clubCertified: 1, clubPeople: 1 }))).toBeNull()
  })
})
