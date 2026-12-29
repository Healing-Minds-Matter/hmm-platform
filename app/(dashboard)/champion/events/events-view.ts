// Pure helpers for the Champion Events page (Champion redesign 10), copied
// from the Super Admin Events page (super-admin/events/sa-events-view.ts) and
// kept apart from the components so they can be tested. The calendar works in
// Sri Lanka days ("wall-clock" Dates, see lib/org-date.ts).

import { CALENDAR_VIEWS, type CalendarView } from '@/app/(dashboard)/super-admin/events/date-grid'
import { EVENT_TYPE_OPTIONS } from '@/app/(dashboard)/super-admin/events/event-type'
import { isEventForClub, type WithEventClubs } from '@/lib/event-clubs'
import { toOrgWallClock } from '@/lib/org-date'

export const BASE_PATH = '/champion/events'

// ── Views ───────────────────────────────────────────────────────────────────
// The prototype's order. "Agenda" is shown as "List"; its value in the web
// address stays "agenda" so existing links and bookmarks still work.
export const VIEW_ORDER: CalendarView[] = ['month', 'week', 'quarter', 'year', 'agenda']
export const VIEW_LABEL: Record<CalendarView, string> = { month: 'Month', week: 'Week', quarter: 'Quarter', year: 'Year', agenda: 'List' }
export const VIEWS_COMPLETE = CALENDAR_VIEWS.every(v => VIEW_ORDER.includes(v))

// ── The web address ─────────────────────────────────────────────────────────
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

/** The same addresses the page has always used (view, year, month, day for Week, club, type, q, event). */
export function calendarHref(s: CalendarState, o: HrefOverrides = {}): string {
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
  return `${BASE_PATH}?${params.toString()}`
}

/** A whole number from the address, or the fallback when it is missing or nonsense. */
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
// (an event for all clubs matches every club), as before.
export function filterByClub<T extends WithEventClubs>(events: T[], club: string): T[] {
  return club ? events.filter(e => isEventForClub(e, club)) : events
}

export function hasFilters(s: Pick<CalendarState, 'club' | 'type' | 'q'>): boolean {
  return !!(s.club || s.type || s.q)
}

// ── Month day boxes ─────────────────────────────────────────────────────────
export const PILLS_PER_DAY = 2

export function dayPills<T>(events: T[], max = PILLS_PER_DAY): { shown: T[]; more: number } {
  return { shown: events.slice(0, max), more: Math.max(0, events.length - max) }
}

/** Events grouped by their Sri Lanka day ("2026-12-09"). */
export function eventsByDay<T extends { starts_at: string }>(events: T[]): Record<string, T[]> {
  const out: Record<string, T[]> = {}
  for (const e of events) (out[toOrgWallClock(e.starts_at).toISOString().slice(0, 10)] ??= []).push(e)
  return out
}

/** Events that start in this Sri Lanka month. */
export function inMonth<T extends { starts_at: string }>(events: T[], year: number, month: number): T[] {
  return events.filter(e => { const w = toOrgWallClock(e.starts_at); return w.getUTCFullYear() === year && w.getUTCMonth() + 1 === month })
}

// ── Quarter / Year: per-month type mix ──────────────────────────────────────
export type TypeShare = { type: string; label: string; count: number }

export function typeMix(events: { type: string }[]): TypeShare[] {
  const known = new Set(EVENT_TYPE_OPTIONS.map(t => t.value))
  const counts: Record<string, number> = {}
  for (const e of events) {
    const key = known.has(e.type) ? e.type : 'other'
    counts[key] = (counts[key] ?? 0) + 1
  }
  return EVENT_TYPE_OPTIONS.filter(t => counts[t.value]).map(t => ({ type: t.value, label: t.label, count: counts[t.value] }))
}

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

// ── Right column: Coming up ─────────────────────────────────────────────────
export const COMING_UP_LIMIT = 4

/**
 * The next events that haven't finished, soonest first, from every club (and
 * events for all clubs), following the club filter (type and search are in
 * the query). `events` = not cancelled, not finished.
 */
export function comingUp<T extends WithEventClubs & { starts_at: string; ends_at: string | null }>(events: T[], club: string, now: Date, limit = COMING_UP_LIMIT): { list: T[]; total: number } {
  const matching = filterByClub(events.filter(e => !isPast(e, now)), club)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  return { list: matching.slice(0, limit), total: matching.length }
}

/** The query filter for "hasn't finished": ends later, or starts later when it has no end. */
export function notFinishedFilter(nowIso: string): string {
  return `ends_at.gte."${nowIso}",and(ends_at.is.null,starts_at.gte."${nowIso}")`
}

// ── Header ──────────────────────────────────────────────────────────────────
export const NEXT_DAYS = 30

export function nextDaysWindow(now: Date, days = NEXT_DAYS): { from: string; to: string } {
  return { from: now.toISOString(), to: new Date(now.getTime() + days * 86_400_000).toISOString() }
}

/** "Next 30 days · 6 events · Updated 10:30 AM"; without the count when it couldn't be loaded. */
export function headerLine(next30: number | null, updated: string): string {
  return next30 == null ? `Updated ${updated}` : `Next ${NEXT_DAYS} days · ${countLabel(next30)} · Updated ${updated}`
}
