// Super Admin dashboard: "Gatekeeper activity across Sri Lanka" map (portal
// redesign, Dec 2026). Per-club and per-district figures from rows the server
// has already read. Pure, so the rules are tested.
//
// People counted are the dashboard's usual set: active Gatekeepers and
// Champions in active clubs. Certification status uses the same rules as every
// other screen (personCertStatus), whatever the certification type.

import { personCertStatus, type CurrentCert } from '@/lib/cert-summary'
import { isEventForClub, type WithEventClubs } from '@/lib/event-clubs'
import { MALDIVES, normaliseDistrict } from '@/lib/districts'

export type MapMetric = 'cert' | 'active' | 'exp' | 'ev'
export type MetricValues = Record<MapMetric, number>

export const MAP_METRICS: { id: MapMetric; label: string; unit: (n: number) => string }[] = [
  { id: 'cert', label: 'Certified gatekeepers', unit: n => `${n} certified gatekeeper${n === 1 ? '' : 's'}` },
  { id: 'active', label: 'Active gatekeepers', unit: n => `${n} active gatekeeper${n === 1 ? '' : 's'}` },
  { id: 'exp', label: 'Expiring certifications', unit: n => `${n} certification${n === 1 ? '' : 's'} expiring` },
  { id: 'ev', label: 'Upcoming events', unit: n => `${n} upcoming event${n === 1 ? '' : 's'}` },
]

/** Days ahead the "Upcoming events" figure looks. */
export const MAP_EVENT_DAYS = 30

export type MapClubInput = { id: string; name: string; district: string | null }
export type MapPerson = { id: string; full_name: string; role: 'champion' | 'gatekeeper'; club_id: string | null }
export type MapEvent = WithEventClubs & { id: string }

export type MapClub = {
  id: string
  name: string
  /** A stored district name, "Maldives", or null when not set yet. */
  district: string | null
  values: MetricValues
  /** Active Champions' names, A–Z. */
  champions: string[]
}

export type MapGroup = {
  /** District name, or "Maldives". */
  name: string
  clubs: MapClub[]
  /** Totals for the group; an event counts once even when it is for several of its clubs. */
  values: MetricValues
  champions: number
}

export type ActivityMapData = {
  /** Every active club, A–Z. */
  clubs: MapClub[]
  /** Districts with at least one club, plus Maldives when it has clubs, keyed by name. */
  groups: Record<string, MapGroup>
  /** Over every club with a district; each event once. */
  totals: MetricValues
  placedClubs: number
  /** Active clubs whose district isn't set yet (not on the map). */
  withoutDistrict: number
  /** Some upcoming event is for all clubs, so it counts in every club and district. */
  hasAllClubEvents: boolean
}

const zero = (): MetricValues => ({ cert: 0, active: 0, exp: 0, ev: 0 })

export function activityMapData(input: {
  clubs: MapClubInput[]
  people: MapPerson[]
  certsByHolder: Map<string, CurrentCert[]>
  /** Upcoming, not cancelled, within MAP_EVENT_DAYS. */
  events: MapEvent[]
}): ActivityMapData {
  const clubIds = new Set(input.clubs.map(c => c.id))
  const values = new Map(input.clubs.map(c => [c.id, zero()]))
  const champions = new Map<string, string[]>(input.clubs.map(c => [c.id, []]))

  for (const p of input.people) {
    if (!p.club_id || !clubIds.has(p.club_id)) continue
    const v = values.get(p.club_id)!
    const certs = input.certsByHolder.get(p.id) ?? []
    // Same as the "Certifications expiring" card: expiring-soon certificates
    // of Champions and Gatekeepers.
    v.exp += certs.filter(c => c.status === 'expiring_soon' && c.expires_on).length
    if (p.role === 'gatekeeper') {
      v.active++
      const s = personCertStatus(true, certs)
      if (s === 'certified' || s === 'expiring_soon') v.cert++
    } else {
      champions.get(p.club_id)!.push(p.full_name)
    }
  }

  const eventsByClub = new Map<string, Set<string>>(input.clubs.map(c => [c.id, new Set()]))
  for (const e of input.events) {
    for (const c of input.clubs) if (isEventForClub(e, c.id)) eventsByClub.get(c.id)!.add(e.id)
  }

  const clubs: MapClub[] = input.clubs
    .map(c => {
      const v = values.get(c.id)!
      v.ev = eventsByClub.get(c.id)!.size
      return {
        id: c.id,
        name: c.name,
        district: normaliseDistrict(c.district),
        values: v,
        champions: champions.get(c.id)!.sort((a, b) => a.localeCompare(b)),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  const sumGroup = (name: string, members: MapClub[]): MapGroup => {
    const v = zero()
    const ev = new Set<string>()
    for (const c of members) {
      v.cert += c.values.cert
      v.active += c.values.active
      v.exp += c.values.exp
      for (const id of eventsByClub.get(c.id)!) ev.add(id)
    }
    v.ev = ev.size
    return { name, clubs: members, values: v, champions: members.reduce((n, c) => n + c.champions.length, 0) }
  }

  const placed = clubs.filter(c => c.district)
  const groups: Record<string, MapGroup> = {}
  for (const name of new Set(placed.map(c => c.district!))) {
    groups[name] = sumGroup(name, placed.filter(c => c.district === name))
  }

  return {
    clubs,
    groups,
    totals: sumGroup('all', placed).values,
    placedClubs: placed.length,
    withoutDistrict: clubs.length - placed.length,
    hasAllClubEvents: input.events.some(e => e.is_all_clubs) && placed.length > 0,
  }
}

/** Clubs in a group, highest value first, then A–Z. */
export function rankClubs(clubs: MapClub[], metric: MapMetric): MapClub[] {
  return [...clubs].sort((a, b) => b.values[metric] - a.values[metric] || a.name.localeCompare(b.name))
}

/** Groups with clubs, highest value first, then most clubs, then A–Z. */
export function rankGroups(groups: Record<string, MapGroup>, metric: MapMetric): MapGroup[] {
  return Object.values(groups).sort((a, b) =>
    b.values[metric] - a.values[metric] || b.clubs.length - a.clubs.length || a.name.localeCompare(b.name))
}

/** Clubs whose name or district contains the text (any case), A–Z, at most `limit`. */
export function searchClubs(clubs: MapClub[], query: string, limit = 8): MapClub[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return clubs.filter(c => c.name.toLowerCase().includes(q) || (c.district ?? '').toLowerCase().includes(q)).slice(0, limit)
}

/** "Colombo district", "Maldives", or "No district set yet". */
export function placeLabel(district: string | null): string {
  if (!district) return 'No district set yet'
  return district === MALDIVES ? MALDIVES : `${district} district`
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
