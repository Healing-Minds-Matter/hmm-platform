// Super Admin club page (portal redesign, Dec 2026): the figures, roster
// badges, filters, paging and links for /super-admin/clubs/[id]. Pure, so the
// rules are tested. The figures use the same rules the page used before the
// redesign: certified = an active Champion or Gatekeeper holding at least one
// current certificate, of any type, that is valid or expiring soon
// (personCertStatus / certifiedFigures in lib/cert-summary.ts).

import { certifiedFigures, personCertStatus, type CurrentCert } from '@/lib/cert-summary'
import { formatCertDate } from '@/lib/certification-types'

export const CLUB_PAGE_SIZE = 10

export type ClubTab = 'roster' | 'events'

export type ClubPageParams = { tab: ClubTab; gkQ: string; evQ: string; evType: string; page: number }

type RawParams = { tab?: string; gkQ?: string; evQ?: string; evType?: string; page?: string }

/** The page's URL params, as the page has always used them (tab, gkQ, evQ, evType, page). */
export function parseClubPageParams(raw: RawParams): ClubPageParams {
  return {
    tab: raw.tab === 'events' ? 'events' : 'roster',
    gkQ: (raw.gkQ ?? '').trim(),
    evQ: (raw.evQ ?? '').trim(),
    evType: raw.evType ?? '',
    page: Math.max(1, parseInt(raw.page ?? '1', 10) || 1),
  }
}

/** Link to the club page with some params changed. Defaults are left out. Changing anything but the page goes back to page 1. */
/** A page with the club tabs (club page, champion page): its URL with some params changed. Any change but `page` goes back to page 1. */
export function listPageHref(basePath: string, p: ClubPageParams, change: Partial<ClubPageParams> = {}): string {
  const next: ClubPageParams = { ...p, ...change }
  if (!('page' in change)) next.page = 1
  const usp = new URLSearchParams()
  if (next.tab !== 'roster') usp.set('tab', next.tab)
  if (next.gkQ) usp.set('gkQ', next.gkQ)
  if (next.evQ) usp.set('evQ', next.evQ)
  if (next.evType) usp.set('evType', next.evType)
  if (next.page > 1) usp.set('page', String(next.page))
  const qs = usp.toString()
  return `${basePath}${qs ? `?${qs}` : ''}`
}

export function clubPageHref(clubId: string, p: ClubPageParams, change: Partial<ClubPageParams> = {}): string {
  return listPageHref(`/super-admin/clubs/${clubId}`, p, change)
}

// ── Figures ─────────────────────────────────────────────────────────────────

export type Person = { id: string; full_name: string; email: string; is_active: boolean }
export type ClubEvent = { id: string; title: string; starts_at: string }

export type ClubFigures = {
  gatekeepers: { total: number; active: number; inactive: number }
  champions: { total: number; active: number }
  cert: {
    /** Active Champions and Gatekeepers. */
    people: number
    certified: number
    expiringSoon: number
    /** Certified and not expiring soon. */
    valid: number
    /** Expired or holding no certificate. */
    notCertified: number
    /** Rounded %, or null when there's nobody to count. */
    pct: number | null
  }
  events: { upcoming: number; next: ClubEvent | null }
}

export function clubFigures({ champions, gatekeepers, byHolder, events, now = new Date() }: {
  champions: Person[]
  gatekeepers: Person[]
  byHolder: Map<string, CurrentCert[]>
  /** The club's events (its own and all-club ones), not cancelled, sorted by start. */
  events: ClubEvent[]
  now?: Date
}): ClubFigures {
  const activeGk = gatekeepers.filter(g => g.is_active).length
  const pool = [...champions, ...gatekeepers].filter(p => p.is_active).map(p => p.id)
  const { certified, expiringSoon } = certifiedFigures(byHolder, pool)
  const upcoming = events.filter(e => new Date(e.starts_at) > now)
  return {
    gatekeepers: { total: gatekeepers.length, active: activeGk, inactive: gatekeepers.length - activeGk },
    champions: { total: champions.length, active: champions.filter(c => c.is_active).length },
    cert: {
      people: pool.length,
      certified,
      expiringSoon,
      valid: certified - expiringSoon,
      notCertified: pool.length - certified,
      pct: pool.length ? Math.round((certified / pool.length) * 100) : null,
    },
    events: { upcoming: upcoming.length, next: upcoming[0] ?? null },
  }
}

/** True once the event has started (shown dimmed in the Events tab). */
export function hasStarted(startsAt: string, now: Date = new Date()): boolean {
  return new Date(startsAt).getTime() <= now.getTime()
}

// ── Roster certification badge ──────────────────────────────────────────────

export type RosterBadge = { tone: 'ok' | 'warn' | 'err' | 'none' | 'off'; text: string }

const latest = (dates: (string | null)[]): string | null | undefined =>
  dates.includes(null) ? null : (dates as string[]).sort().at(-1)

/**
 * One badge per Gatekeeper, from all their current certificates (any type):
 * "Valid until Mar 2027" / "Valid, no expiry", "Expires 3 Feb", "Expired",
 * "Not certified", or "—" for an inactive Gatekeeper.
 */
export function rosterBadge(isActive: boolean, certs: CurrentCert[] | undefined): RosterBadge {
  const status = personCertStatus(isActive, certs)
  if (status === 'inactive') return { tone: 'off', text: '—' }
  if (status === 'none') return { tone: 'none', text: 'Not certified' }
  if (status === 'expired') return { tone: 'err', text: 'Expired' }
  const pick = (certs ?? []).filter(c => c.status === (status === 'certified' ? 'valid' : 'expiring_soon')).map(c => c.expires_on)
  const until = latest(pick)
  if (status === 'certified') {
    if (until === null) return { tone: 'ok', text: 'Valid, no expiry' }
    return { tone: 'ok', text: until ? `Valid until ${monthYear(until)}` : 'Valid' }
  }
  return { tone: 'warn', text: until ? `Expires ${formatCertDate(until).replace(/,? \d{4}$/, '')}` : 'Expiring soon' }
}

function monthYear(date: string): string {
  const [y, m] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

// ── Filters and paging ──────────────────────────────────────────────────────

export function filterRoster<T extends { full_name: string; email: string }>(rows: T[], q: string): T[] {
  const s = q.toLowerCase()
  return s ? rows.filter(g => g.full_name.toLowerCase().includes(s) || g.email.toLowerCase().includes(s)) : rows
}

export function filterEvents<T extends { title: string; venue: string | null; type: string }>(rows: T[], q: string, type: string): T[] {
  const s = q.toLowerCase()
  return rows.filter(e => (!s || e.title.toLowerCase().includes(s) || (e.venue ?? '').toLowerCase().includes(s)) && (!type || e.type === type))
}

export type Paged<T> = { rows: T[]; page: number; pages: number; total: number; from: number; to: number }

export function pageOf<T>(rows: T[], page: number, size = CLUB_PAGE_SIZE): Paged<T> {
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const p = Math.min(Math.max(1, page), pages)
  const start = (p - 1) * size
  const slice = rows.slice(start, start + size)
  return { rows: slice, page: p, pages, total: rows.length, from: rows.length ? start + 1 : 0, to: start + slice.length }
}
