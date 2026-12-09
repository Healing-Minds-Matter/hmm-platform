import { describe, expect, it } from 'vitest'
import {
  GATEKEEPER_STATUSES, gatekeeperFilterChips, gatekeeperListHref, hasGatekeeperFilters, languageLabel, parseGatekeeperListParams,
  withGatekeeperQuickView,
} from './gatekeeper-list'

const base = parseGatekeeperListParams({})

describe('parseGatekeeperListParams', () => {
  it('defaults', () => {
    expect(base).toEqual({ q: '', status: '', club: '', champion: '', cert: '', cstatus: '', page: 1 })
    expect(hasGatekeeperFilters(base)).toBe(false)
  })
  it('keeps the existing URL keys and drops unknown values', () => {
    expect(parseGatekeeperListParams({ q: ' kas ', status: 'expiring_soon', club: 'c1', champion: 'h1', cert: 't1', cstatus: 'expired', page: '3' }))
      .toEqual({ q: 'kas', status: 'expiring_soon', club: 'c1', champion: 'h1', cert: 't1', cstatus: 'expired', page: 3 })
    expect(parseGatekeeperListParams({ status: 'active', cstatus: 'bogus', page: '-1' })).toMatchObject({ status: '', cstatus: '', page: 1 })
  })
  it('ignores a certification status with No certifications', () => {
    expect(parseGatekeeperListParams({ cert: 'none', cstatus: 'valid' }).cstatus).toBe('')
  })
})

it('status buttons: All, then every person status', () => {
  expect(GATEKEEPER_STATUSES.map(s => s.label)).toEqual(['All', 'Certified', 'Expiring soon', 'Expired', 'No certifications', 'Inactive'])
})

describe('gatekeeperListHref and chips', () => {
  const p = parseGatekeeperListParams({ q: 'kas', status: 'certified', club: 'c1', champion: 'h1', cert: 't1', cstatus: 'valid', page: '2' })
  it('builds the URL, back to page 1 on a change', () => {
    expect(gatekeeperListHref(base)).toBe('/super-admin/gatekeepers')
    expect(gatekeeperListHref(p, { status: '' })).toBe('/super-admin/gatekeepers?q=kas&club=c1&champion=h1&cert=t1&cstatus=valid')
    expect(gatekeeperListHref(p, { page: 4 })).toContain('page=4')
    expect(gatekeeperListHref(p, { cert: 'none' })).not.toContain('cstatus')
  })
  it('one chip per filter, each removing only itself', () => {
    const chips = gatekeeperFilterChips(p, [{ id: 'c1', name: 'Alpha' }], [{ id: 'h1', full_name: 'Anne Silva' }], [{ id: 't1', name: 'Mental Health First Aid' }])
    expect(chips.map(c => c.label)).toEqual(['“kas”', 'Certified', 'Alpha', 'Anne Silva', 'Mental Health First Aid', 'Valid'])
    expect(chips.find(c => c.key === 'champion')!.href).toBe('/super-admin/gatekeepers?q=kas&club=c1&status=certified&cert=t1&cstatus=valid')
    expect(hasGatekeeperFilters(p)).toBe(true)
  })
})

describe('quick view helpers', () => {
  it('adds and removes gatekeeper=<id>, keeping the filters', () => {
    expect(withGatekeeperQuickView('/super-admin/gatekeepers?club=c1&page=2', 'g')).toBe('/super-admin/gatekeepers?club=c1&page=2&gatekeeper=g')
    expect(withGatekeeperQuickView('/super-admin/gatekeepers?gatekeeper=g&club=c1', null)).toBe('/super-admin/gatekeepers?club=c1')
    expect(withGatekeeperQuickView('/super-admin/gatekeepers?gatekeeper=g', null)).toBe('/super-admin/gatekeepers')
  })
  it('builds from the router\'s pathname and query, even an empty one (HMM-481)', () => {
    expect(withGatekeeperQuickView('/super-admin/gatekeepers?', 'a')).toBe('/super-admin/gatekeepers?gatekeeper=a')
    expect(withGatekeeperQuickView('/super-admin/gatekeepers?', null)).toBe('/super-admin/gatekeepers')
    expect(withGatekeeperQuickView(`/super-admin/gatekeepers?${new URLSearchParams('q=zz&gatekeeper=a')}`, 'b')).toBe('/super-admin/gatekeepers?q=zz&gatekeeper=b')
    expect(withGatekeeperQuickView(`/super-admin/gatekeepers?${new URLSearchParams('q=zz+club&gatekeeper=a')}`, null)).toBe('/super-admin/gatekeepers?q=zz+club')
  })
  it('language names', () => {
    expect(['en', 'si', 'ta', 'xx', null].map(languageLabel)).toEqual(['English', 'Sinhala', 'Tamil', 'xx', 'Not on file'])
  })
})
