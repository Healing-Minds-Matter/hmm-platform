// Announcements list rules for the redesigned Super Admin page (portal
// redesign, Dec 2026, HMM-337). Pure functions, so they are unit-tested
// (announcement-list.test.ts) and shared by the page and its parts.
//
// - Status: a draft is always Draft; a published one is Scheduled before its
//   publication moment, Expired from its expiry moment, else Active (same rule
//   as announcement-status.ts, which the Champion portal still uses).
// - Order (design decision, 8 Dec): urgent first, then newest publication
//   date; id breaks ties so the order never jumps.

export type AnnouncementTab = 'active' | 'scheduled' | 'drafts' | 'expired'
export type StatusFilter = AnnouncementTab | 'all'
export type Priority = 'standard' | 'mandatory' | 'urgent'
export type Audience = 'all' | 'champions' | 'gatekeepers' | 'specific_clubs'

export type AnnouncementRow = {
  id: string
  title: string
  body: string
  publish_date: string
  expiry_date: string | null
  priority: Priority
  audience: Audience
  status: 'draft' | 'published'
  is_pinned: boolean
  /** "Specific clubs": every club. */
  is_all_clubs: boolean
  /** "Specific clubs": the clubs' names, A to Z. */
  club_names: string[]
  /** People picked inside those clubs; 0 = everyone in them. */
  recipient_count: number
}

export type ListParams = { q: string; audience: Audience | ''; status: StatusFilter }

const AUDIENCES: Audience[] = ['all', 'champions', 'gatekeepers', 'specific_clubs']
const TABS: AnnouncementTab[] = ['active', 'scheduled', 'drafts', 'expired']

export function parseListParams(raw: { q?: string | null; audience?: string | null; status?: string | null }): ListParams {
  const audience = AUDIENCES.find(a => a === raw.audience) ?? ''
  const status = TABS.find(t => t === raw.status) ?? 'all'
  return { q: (raw.q ?? '').trim(), audience, status }
}

/** The list's URL for these filters (and an optional open announcement). */
export function listHref(p: ListParams, view?: string | null): string {
  const usp = new URLSearchParams()
  if (p.q) usp.set('q', p.q)
  if (p.audience) usp.set('audience', p.audience)
  if (p.status !== 'all') usp.set('status', p.status)
  if (view) usp.set('view', view)
  const qs = usp.toString()
  return qs ? `/super-admin/announcements?${qs}` : '/super-admin/announcements'
}

export function announcementTab(a: Pick<AnnouncementRow, 'status' | 'publish_date' | 'expiry_date'>, now: Date): AnnouncementTab {
  if (a.status === 'draft') return 'drafts'
  const t = now.getTime()
  if (new Date(a.publish_date).getTime() > t) return 'scheduled'
  if (a.expiry_date && new Date(a.expiry_date).getTime() <= t) return 'expired'
  return 'active'
}

export function sortAnnouncements<T extends Pick<AnnouncementRow, 'id' | 'priority' | 'publish_date'>>(rows: T[]): T[] {
  return [...rows].sort((a, b) =>
    Number(b.priority === 'urgent') - Number(a.priority === 'urgent')
    || new Date(b.publish_date).getTime() - new Date(a.publish_date).getTime()
    || a.id.localeCompare(b.id))
}

/** Search (title only, as today), audience and status tab, in list order. */
export function filterAnnouncements(rows: AnnouncementRow[], p: ListParams, now: Date): AnnouncementRow[] {
  const q = p.q.toLowerCase()
  return sortAnnouncements(rows.filter(a =>
    (!q || a.title.toLowerCase().includes(q))
    && (!p.audience || a.audience === p.audience)
    && (p.status === 'all' || announcementTab(a, now) === p.status)))
}

/** How many announcements each status tab holds (not narrowed by search or audience, as today). */
export function tabCounts(rows: AnnouncementRow[], now: Date): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = { all: rows.length, active: 0, scheduled: 0, drafts: 0, expired: 0 }
  for (const a of rows) counts[announcementTab(a, now)]++
  return counts
}

/**
 * How far an active announcement is through its showing time, in % (3–100,
 * so a new one still shows a sliver). Null when it isn't active or has no
 * expiry date: then there is no end to measure against, and a guessed one
 * could be wrong.
 */
export function timeElapsedPct(a: Pick<AnnouncementRow, 'status' | 'publish_date' | 'expiry_date'>, now: Date): number | null {
  if (!a.expiry_date || announcementTab(a, now) !== 'active') return null
  const start = new Date(a.publish_date).getTime()
  const end = new Date(a.expiry_date).getTime()
  if (!(end > start)) return null
  const pct = ((now.getTime() - start) / (end - start)) * 100
  return Math.round(Math.max(3, Math.min(100, pct)))
}

export const STATUS_LABEL: Record<AnnouncementTab, string> = { active: 'Active', scheduled: 'Scheduled', drafts: 'Draft', expired: 'Expired' }
export const TAB_LABEL: Record<StatusFilter, string> = { all: 'All', active: 'Active', scheduled: 'Scheduled', drafts: 'Drafts', expired: 'Expired' }
// The stored values map 1:1 to the design's names.
export const PRIORITY_LABEL: Record<Priority, string> = { standard: 'Standard', mandatory: 'Mandatory', urgent: 'Urgent' }
export const AUDIENCE_NAME: Record<Audience, string> = { all: 'Everyone', champions: 'Champions', gatekeepers: 'Gatekeepers', specific_clubs: 'Specific clubs' }

/** Short "who sees it" line for a card, e.g. "Champions only" or "Kandy +2 more". */
export function audienceShort(a: Pick<AnnouncementRow, 'audience' | 'is_all_clubs' | 'club_names'>): string {
  switch (a.audience) {
    case 'all': return 'Everyone'
    case 'champions': return 'Champions only'
    case 'gatekeepers': return 'Gatekeepers only'
    case 'specific_clubs':
      if (a.is_all_clubs) return 'All clubs'
      if (a.club_names.length === 0) return 'Specific clubs'
      return a.club_names.length === 1 ? a.club_names[0] : `${a.club_names[0]} +${a.club_names.length - 1} more`
  }
}
