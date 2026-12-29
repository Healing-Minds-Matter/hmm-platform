import { describe, expect, it } from 'vitest'
import type { CurrentCert } from '@/lib/cert-summary'
import type { CertificateStatus } from '@/lib/certificates'
import {
  activityMapData, placeLabel, rankClubs, rankGroups, searchClubs,
  type MapClubInput, type MapEvent, type MapPerson,
} from '@/lib/dashboard-activity-map'

const cert = (holder: string, status: CertificateStatus, type = 'first-aid', expires: string | null = '2027-01-15'): CurrentCert =>
  ({ id: `${holder}-${type}-${status}`, holder_id: holder, type_id: type, status, achieved_on: '2025-01-01', expires_on: expires })

const clubs: MapClubInput[] = [
  { id: 'kan', name: 'Kandy Chapter', district: 'Kandy' },
  { id: 'col', name: 'Colombo Chapter', district: 'Colombo' },
  { id: 'col2', name: 'Colombo West', district: 'colombo' },
  { id: 'male', name: 'Malé', district: 'Maldives' },
  { id: 'bul', name: 'Bulk test', district: null },
]

const people: MapPerson[] = [
  { id: 'g1', full_name: 'Gk One', role: 'gatekeeper', club_id: 'col' },
  { id: 'g2', full_name: 'Gk Two', role: 'gatekeeper', club_id: 'col' },
  { id: 'g3', full_name: 'Gk Three', role: 'gatekeeper', club_id: 'col' },
  { id: 'g4', full_name: 'Gk Four', role: 'gatekeeper', club_id: 'kan' },
  { id: 'g5', full_name: 'Gk Five', role: 'gatekeeper', club_id: 'bul' },
  { id: 'g6', full_name: 'Gk Six', role: 'gatekeeper', club_id: 'gone' }, // not an active club
  { id: 'c1', full_name: 'Zara Champion', role: 'champion', club_id: 'col' },
  { id: 'c2', full_name: 'Amal Champion', role: 'champion', club_id: 'col' },
  { id: 'c3', full_name: 'Kamal Champion', role: 'champion', club_id: 'kan' },
]

const certsByHolder = new Map<string, CurrentCert[]>([
  ['g1', [cert('g1', 'valid')]],
  ['g2', [cert('g2', 'expiring_soon')]],                       // still certified, and one expiring
  ['g3', [cert('g3', 'expired')]],                             // not certified
  ['g4', [cert('g4', 'valid', 'a'), cert('g4', 'expiring_soon', 'b')]],
  ['c1', [cert('c1', 'expiring_soon')]],                       // Champions' expiring certificates count too
])

const events: MapEvent[] = [
  { id: 'e-all', is_all_clubs: true, event_clubs: [] },
  { id: 'e-col', is_all_clubs: false, event_clubs: [{ club_id: 'col' }, { club_id: 'col2' }] },
  { id: 'e-kan', is_all_clubs: false, event_clubs: [{ club_id: 'kan' }] },
]

const data = activityMapData({ clubs, people, certsByHolder, events })
const club = (id: string) => data.clubs.find(c => c.id === id)!

describe('activityMapData', () => {
  it('counts each club with the dashboard rules, whatever the certification type', () => {
    expect(club('col').values).toEqual({ cert: 2, active: 3, exp: 2, ev: 2 })
    expect(club('kan').values).toEqual({ cert: 1, active: 1, exp: 1, ev: 2 })
    expect(club('col2').values).toEqual({ cert: 0, active: 0, exp: 0, ev: 2 })
  })

  it("lists each club's active Champions A–Z", () => {
    expect(club('col').champions).toEqual(['Amal Champion', 'Zara Champion'])
    expect(club('male').champions).toEqual([])
  })

  it('normalises the stored district and groups clubs by it, Maldives included', () => {
    expect(club('col2').district).toBe('Colombo')
    expect(Object.keys(data.groups).sort()).toEqual(['Colombo', 'Kandy', 'Maldives'])
    expect(data.groups.Colombo.clubs.map(c => c.id).sort()).toEqual(['col', 'col2'])
    expect(data.groups.Colombo.champions).toBe(2)
  })

  it('counts an event once per group, even when it is for several of its clubs', () => {
    expect(data.groups.Colombo.values).toEqual({ cert: 2, active: 3, exp: 2, ev: 2 })
    expect(data.totals.ev).toBe(3)
    expect(data.hasAllClubEvents).toBe(true)
  })

  it('leaves clubs without a district off the map and counts them', () => {
    expect(data.withoutDistrict).toBe(1)
    expect(data.placedClubs).toBe(4)
    expect(data.totals.active).toBe(4) // Bulk test's gatekeeper isn't on the map
    expect(club('bul').values.active).toBe(1)
  })

  it('handles no clubs', () => {
    const empty = activityMapData({ clubs: [], people, certsByHolder, events })
    expect(empty).toMatchObject({ clubs: [], groups: {}, placedClubs: 0, withoutDistrict: 0, hasAllClubEvents: false })
    expect(empty.totals).toEqual({ cert: 0, active: 0, exp: 0, ev: 0 })
  })
})

describe('ranking and search', () => {
  it('ranks clubs and districts by the chosen figure', () => {
    expect(rankClubs(data.groups.Colombo.clubs, 'active').map(c => c.id)).toEqual(['col', 'col2'])
    expect(rankClubs(data.groups.Colombo.clubs, 'ev').map(c => c.id)).toEqual(['col', 'col2']) // tie: A–Z
    expect(rankGroups(data.groups, 'active').map(g => g.name)).toEqual(['Colombo', 'Kandy', 'Maldives'])
  })

  it('finds clubs by club or district name', () => {
    expect(searchClubs(data.clubs, 'west').map(c => c.id)).toEqual(['col2'])
    expect(searchClubs(data.clubs, 'KANDY').map(c => c.id)).toEqual(['kan'])
    expect(searchClubs(data.clubs, 'maldives').map(c => c.id)).toEqual(['male'])
    expect(searchClubs(data.clubs, '  ')).toEqual([])
  })

  it('describes where a club is', () => {
    expect(placeLabel('Kandy')).toBe('Kandy district')
    expect(placeLabel('Maldives')).toBe('Maldives')
    expect(placeLabel(null)).toBe('No district set yet')
  })
})
