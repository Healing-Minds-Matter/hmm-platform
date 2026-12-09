// Pure helpers for the redesigned Super Admin Events page (portal redesign,
// Dec 2026, HMM-334). Kept apart from the components so they can be tested.
// The Champion portal still uses events-calendar.tsx and date-grid.ts, which
// are unchanged.

import { CALENDAR_VIEWS, type CalendarView } from './date-grid'
import { CERTIFICATION_PROGRAMME_EVENT, EVENT_TYPE_OPTIONS } from './event-type'
import { isEventForClub, type WithEventClubs } from '@/lib/event-clubs'
import { toOrgWallClock } from '@/lib/org-date'

// ── Views ───────────────────────────────────────────────────────────────────
// The prototype's order. "Agenda" is shown as "List"; its value in the web
// address stays "agenda" so existing links (dashboard, bookmarks) still work.
export const SA_VIEW_ORDER: CalendarView[] = ['month', 'week', 'quarter', 'year', 'agenda']
export const SA_VIEW_LABEL: Record<CalendarView, string> = { month: 'Month', week: 'Week', quarter: 'Quarter', year: 'Year', agenda: 'List' }

// Every view the calendar knows is offered (nothing dropped by the reorder).
export const SA_VIEWS_COMPLETE = CALENDAR_VIEWS.every(v => SA_VIEW_ORDER.includes(v))

// ── The web address ─────────────────────────────────────────────────────────
// View, date and filters live in the address so a reload, a shared link or
// closing the details returns to the same calendar position (Story 6.1 AC4).
export type CalendarState = {
  view: CalendarView
  year: number
  month: number // 1-12
  day: number
  club: string
  type: string
  q: string
}

export type HrefOverrides = Partial<{ view: string; year: string; month: string; day: string; club: string; type: string; q: string; event: string }>

export function calendarHref(basePath: string, s: CalendarState, o: HrefOverrides = {}): string {
  const view = o.view ?? s.view
  const params = new URLSearchParams()
  if (view !== 'month') params.set('view', view)
  params.set('year', o.year ?? String(s.year))
  params.set('month', o.month ?? String(s.month))
  if (view === 'week') params.set('day', o.day ?? String(s.day))
  const club = o.club ?? s.club
  const type = o.type ?? s.type
  const q = o.q ?? s.q
  if (club) params.set('club', club)
  if (type) params.set('type', type)
  if (q) params.set('q', q)
  if (o.event) params.set('event', o.event)
  return `${basePath}?${params.toString()}`
}

/** Read a whole number from the address, or the fallback when it is missing or nonsense. */
export function intParam(value: string | undefined, fallback: number, min: number, max: number): number {
  const n = value ? Number.parseInt(value, 10) : NaN
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback
}

// ── Moving around ───────────────────────────────────────────────────────────
export function stepDate(view: CalendarView, year: number, month: number, day: number, dir: 1 | -1): { year: number; month: number; day: number } {
  if (view === 'week') {
    const d = new Date(Date.UTC(year, month - 1, day + 7 * dir))
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }
  }
  const months = view === 'year' ? 12 : view === 'quarter' ? 3 : 1
  const d = new Date(Date.UTC(year, month - 1 + months * dir, 1))
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: 1 }
}

// ── Filters ─────────────────────────────────────────────────────────────────
// Type and search are applied by the database query; the club filter here
// (an event for all clubs matches every club).
export function filterByClub<T extends WithEventClubs>(events: T[], club: string): T[] {
  return club ? events.filter(e => isEventForClub(e, club)) : events
}

export function hasFilters(s: Pick<CalendarState, 'club' | 'type' | 'q'>): boolean {
  return !!(s.club || s.type || s.q)
}

// ── Month day boxes ─────────────────────────────────────────────────────────
export const PILLS_PER_DAY = 2

/** The pills that fit in a day box, and how many more are behind "+N more". */
export function dayPills<T>(events: T[], max = PILLS_PER_DAY): { shown: T[]; more: number } {
  return { shown: events.slice(0, max), more: Math.max(0, events.length - max) }
}

/** Events grouped by their Sri Lanka day ("2026-12-09"). */
export function eventsByDay<T extends { starts_at: string }>(events: T[]): Record<string, T[]> {
  const out: Record<string, T[]> = {}
  for (const e of events) (out[toOrgWallClock(e.starts_at).toISOString().slice(0, 10)] ??= []).push(e)
  return out
}

// ── Quarter / Year: per-month type mix ──────────────────────────────────────
export type TypeShare = { type: string; label: string; count: number }

/** How many events of each type, in the legend's order; types with none are left out. */
export function typeMix(events: { type: string }[]): TypeShare[] {
  const known = new Set(EVENT_TYPE_OPTIONS.map(t => t.value))
  const counts: Record<string, number> = {}
  for (const e of events) {
    const key = known.has(e.type) ? e.type : 'other'
    counts[key] = (counts[key] ?? 0) + 1
  }
  return EVENT_TYPE_OPTIONS.filter(t => counts[t.value]).map(t => ({ type: t.value, label: t.label, count: counts[t.value] }))
}

/** The type bar's text for screen readers, e.g. "2 Awareness Program, 1 Other". */
export function typeMixText(mix: TypeShare[]): string {
  return mix.length ? mix.map(m => `${m.count} ${m.label}`).join(', ') : 'No events'
}

export function countLabel(n: number, one = 'event', many = 'events'): string {
  return `${n} ${n === 1 ? one : many}`
}

// ── List view ───────────────────────────────────────────────────────────────
/** Past = it has finished (its end, or its start when it has no end). */
export function isPast(e: { starts_at: string; ends_at: string | null }, now: Date): boolean {
  return new Date(e.ends_at ?? e.starts_at).getTime() < now.getTime()
}

// ── Right column: upcoming certification programmes ─────────────────────────
export const UPCOMING_LIMIT = 4

/**
 * The next certification programmes (an event type, not a certificate), for
 * the club filter in use. `events` = future, not cancelled, soonest first.
 */
export function upcomingProgrammes<T extends WithEventClubs & { type: string }>(events: T[], club: string, limit = UPCOMING_LIMIT): { list: T[]; total: number } {
  const matching = filterByClub(events.filter(e => e.type === CERTIFICATION_PROGRAMME_EVENT), club)
  return { list: matching.slice(0, limit), total: matching.length }
}

export function upcomingEmptyText(clubName: string | null): string {
  return clubName ? `No certification programmes coming up for ${clubName}.` : 'No certification programmes coming up.'
}

// ── Header ──────────────────────────────────────────────────────────────────
export const NEXT_DAYS = 30

export function nextDaysWindow(now: Date, days = NEXT_DAYS): { from: string; to: string } {
  return { from: now.toISOString(), to: new Date(now.getTime() + days * 86_400_000).toISOString() }
}

// ── Places taken ────────────────────────────────────────────────────────────
/**
 * "{n} of {m} places taken" — only when the event has a maximum AND the
 * number comes from the real registrations list (null when that list could
 * not be loaded). Otherwise nothing, and the page shows the list alone.
 */
export function placesTaken(maxParticipants: number | null, registrants: unknown[] | null | undefined): { taken: number; max: number; percent: number } | null {
  if (!maxParticipants || maxParticipants < 1 || !Array.isArray(registrants)) return null
  const taken = registrants.length
  return { taken, max: maxParticipants, percent: Math.min(100, Math.round((taken / maxParticipants) * 100)) }
}

// ── Club picker ─────────────────────────────────────────────────────────────
export const NO_DISTRICT = 'No district set'

/** Clubs grouped by district (A–Z), clubs without one last; names A–Z inside each group. */
export function groupClubsByDistrict<T extends { name: string; district?: string | null }>(clubs: T[]): { district: string; clubs: T[] }[] {
  const groups = new Map<string, T[]>()
  for (const c of clubs) {
    const key = c.district?.trim() || NO_DISTRICT
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(c)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === NO_DISTRICT ? 1 : b === NO_DISTRICT ? -1 : a.localeCompare(b)))
    .map(([district, list]) => ({ district, clubs: [...list].sort((x, y) => x.name.localeCompare(y.name)) }))
}

/** Initials for a registrant's avatar. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}
