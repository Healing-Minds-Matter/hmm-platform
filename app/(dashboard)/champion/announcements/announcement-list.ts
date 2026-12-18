// Announcements list rules for the Champion page (Champion redesign 12),
// copied from the Super Admin page (super-admin/announcements/announcement-list.ts).
// Pure functions, unit-tested in announcements.test.ts.
//
// Which announcements a Champion sees is decided by the database (RLS
// "announcements: champion read"); everything here works on what was loaded.
// - Status: a draft is always Draft; a published one is Scheduled before its
//   publication moment, Expired from its expiry moment, else Active.
// - Order: as before, newest created first, id breaks ties (the query's order).

import { formatOrgDate, formatOrgTime } from '@/lib/org-date'

export const BASE = '/champion/announcements'

export type AnnouncementTab = 'active' | 'scheduled' | 'drafts' | 'expired'
export type StatusFilter = AnnouncementTab | 'all'
export type Priority = 'standard' | 'mandatory' | 'urgent'
export type Audience = 'all' | 'champions' | 'gatekeepers' | 'specific_clubs'
/** The audience menu: Gatekeepers Only is left out, as Champions can't read those. */
export type AudienceFilter = 'all' | 'champions' | 'specific_clubs'

export type ChampionAnnouncement = {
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
  /** As before: the Champion wrote it and may publish (shows Edit). */
  canManage: boolean
  /** The Champion wrote it and may delete announcements (shows Delete), the same rule as the delete action and the database. */
  canDelete: boolean
  /** People picked inside the club, for the Champion's own announcements only (0 = everyone); null otherwise. */
  recipient_count: number | null
}

export type ListParams = { q: string; audience: AudienceFilter | ''; status: StatusFilter }

export const AUDIENCE_FILTERS: AudienceFilter[] = ['all', 'champions', 'specific_clubs']
const TABS: AnnouncementTab[] = ['active', 'scheduled', 'drafts', 'expired']

export function parseListParams(raw: { q?: string | null; audience?: string | null; status?: string | null }): ListParams {
  const audience = AUDIENCE_FILTERS.find(a => a === raw.audience) ?? ''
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
  return qs ? `${BASE}?${qs}` : BASE
}

export function announcementTab(a: Pick<ChampionAnnouncement, 'status' | 'publish_date' | 'expiry_date'>, now: Date): AnnouncementTab {
  if (a.status === 'draft') return 'drafts'
  const t = now.getTime()
  if (new Date(a.publish_date).getTime() > t) return 'scheduled'
  if (a.expiry_date && new Date(a.expiry_date).getTime() <= t) return 'expired'
  return 'active'
}

/** Search: the whole typed phrase, ignoring case, in the title or the message. */
export function matchesSearch(a: Pick<ChampionAnnouncement, 'title' | 'body'>, q: string): boolean {
  const phrase = q.trim().toLowerCase()
  if (!phrase) return true
  return a.title.toLowerCase().includes(phrase) || a.body.toLowerCase().includes(phrase)
}

/** Search, audience and status tab; keeps the loaded order. */
export function filterAnnouncements(rows: ChampionAnnouncement[], p: ListParams, now: Date): ChampionAnnouncement[] {
  return rows.filter(a =>
    matchesSearch(a, p.q)
    && (!p.audience || a.audience === p.audience)
    && (p.status === 'all' || announcementTab(a, now) === p.status))
}

/** How many announcements each status tab holds (not narrowed by search or audience). */
export function tabCounts(rows: ChampionAnnouncement[], now: Date): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = { all: rows.length, active: 0, scheduled: 0, drafts: 0, expired: 0 }
  for (const a of rows) counts[announcementTab(a, now)]++
  return counts
}

/** "4 active, 1 scheduled, 1 in draft." */
export function countsLine(c: Record<StatusFilter, number>): string {
  return `${c.active} active, ${c.scheduled} scheduled, ${c.drafts} in draft.`
}

/** Pinned and showing now, newest publication first. */
export function pinnedNow(rows: ChampionAnnouncement[], now: Date): ChampionAnnouncement[] {
  return rows.filter(a => a.is_pinned && announcementTab(a, now) === 'active')
    .sort((a, b) => b.publish_date.localeCompare(a.publish_date) || a.id.localeCompare(b.id))
}

/** Scheduled (published, publication still ahead), soonest first. Only from what was loaded. */
export function comingUp(rows: ChampionAnnouncement[], now: Date): ChampionAnnouncement[] {
  return rows.filter(a => announcementTab(a, now) === 'scheduled')
    .sort((a, b) => a.publish_date.localeCompare(b.publish_date) || a.id.localeCompare(b.id))
}

/** How far an active announcement is through its showing time, in % (3–100); null without an end. */
export function timeElapsedPct(a: Pick<ChampionAnnouncement, 'status' | 'publish_date' | 'expiry_date'>, now: Date): number | null {
  if (!a.expiry_date || announcementTab(a, now) !== 'active') return null
  const start = new Date(a.publish_date).getTime()
  const end = new Date(a.expiry_date).getTime()
  if (!(end > start)) return null
  const pct = ((now.getTime() - start) / (end - start)) * 100
  return Math.round(Math.max(3, Math.min(100, pct)))
}

export const STATUS_LABEL: Record<AnnouncementTab, string> = { active: 'Active', scheduled: 'Scheduled', drafts: 'Draft', expired: 'Expired' }
export const TAB_LABEL: Record<StatusFilter, string> = { all: 'All', active: 'Active', scheduled: 'Scheduled', drafts: 'Drafts', expired: 'Expired' }
export const PRIORITY_LABEL: Record<Priority, string> = { standard: 'Standard', mandatory: 'Mandatory Action', urgent: 'Urgent Broadcast' }
export const AUDIENCE_FILTER_LABEL: Record<AudienceFilter, string> = { all: 'All Champions & Gatekeepers', champions: 'Champions Only', specific_clubs: 'Club announcements' }

// The live card's audience wording.
const AUDIENCE_LABEL: Record<Audience, string> = {
  all: 'All Champions & Gatekeepers',
  champions: 'Champions Only',
  gatekeepers: 'Gatekeepers Only',
  specific_clubs: 'Specific Cohort',
}

export function audienceText(a: Pick<ChampionAnnouncement, 'audience' | 'is_all_clubs' | 'club_names'>): string {
  if (a.audience === 'specific_clubs') {
    if (a.is_all_clubs) return 'All Clubs'
    if (a.club_names.length) return `Selected Clubs: ${a.club_names.join(', ')}`
  }
  return AUDIENCE_LABEL[a.audience]
}

/** "8 Dec 2026" in Sri Lanka time. */
export const shortDate = (iso: string) => formatOrgDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })
/** "8 Dec 2026, 9:00 am" in Sri Lanka time. */
export const dateTime = (iso: string) => `${shortDate(iso)}, ${formatOrgTime(iso, { hour: 'numeric', minute: '2-digit' })}`

/** The card's date line, as in the prototype. */
export function whenLine(a: Pick<ChampionAnnouncement, 'status' | 'publish_date' | 'expiry_date'>, now: Date): string {
  const tab = announcementTab(a, now)
  const start = tab === 'drafts' ? 'Not published yet' : tab === 'scheduled' ? `Scheduled for ${dateTime(a.publish_date)}` : `Published ${dateTime(a.publish_date)}`
  return a.expiry_date ? `${start} · Expires ${dateTime(a.expiry_date)}` : start
}
