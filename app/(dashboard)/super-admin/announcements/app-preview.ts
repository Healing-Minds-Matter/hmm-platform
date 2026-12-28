// How the Gatekeeper mobile app shows announcements, and the small helper
// texts of the Announcements page and form (HMM-476, HMM-480). Pure functions,
// unit-tested in app-preview.test.ts.
//
// The app rules are copied from the hmm-mobile repo; keep them in step:
//   src/app/(app)/alerts.tsx                     which ones, order, deck of 3, excerpt
//   src/components/pinned-announcement-deck.tsx  the pinned card
//   src/app/announcement/[id].tsx                the MANDATORY / URGENT label
//   src/lib/time-format.ts, resource-format.ts   "3h ago", "2 min read"

import { formatOrgDate, formatOrgTime } from '@/lib/org-date'
import { orgDateOf, resolveSchedule } from '@/lib/announcement-schedule'
import { announcementTab, type AnnouncementRow, type Audience, type Priority } from './announcement-list'

// ── The app's Announcements screen ──────────────────────────────────────────

/** The app's pinned deck features this many; older pinned ones go in the list. */
export const DECK_SIZE = 3

/**
 * Reaches every Gatekeeper. Announcements for chosen clubs are left out of the
 * phone preview: each Gatekeeper only sees their own club's.
 */
export function reachesEveryGatekeeper(a: Pick<AnnouncementRow, 'audience' | 'is_all_clubs'>): boolean {
  return a.audience === 'all' || a.audience === 'gatekeepers' || (a.audience === 'specific_clubs' && a.is_all_clubs)
}

/** What the app shows now: newest first; the 3 newest pinned in the deck, the rest in the list. */
export function appFeed(rows: AnnouncementRow[], now: Date): { deck: AnnouncementRow[]; list: AnnouncementRow[] } {
  const showing = rows
    .filter(a => announcementTab(a, now) === 'active' && reachesEveryGatekeeper(a))
    .sort((a, b) => new Date(b.publish_date).getTime() - new Date(a.publish_date).getTime() || a.id.localeCompare(b.id))
  const deck = showing.filter(a => a.is_pinned).slice(0, DECK_SIZE)
  const inDeck = new Set(deck.map(a => a.id))
  return { deck, list: showing.filter(a => !inDeck.has(a.id)) }
}

/** The message as the app's list shows it: the Markdown marks it knows removed, on one line. */
export function appExcerpt(body: string): string {
  return body
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    .replace(/^-\s+/gm, '')
    .replace(/\r?\n+/g, ' ')
    .trim()
}

export function appTimeAgo(iso: string, now: Date): string {
  const diff = now.getTime() - new Date(iso).getTime()
  if (diff < 60_000) return 'Just now'
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`
}

export function appReadingMinutes(body: string): number | null {
  const words = body.trim().split(/\s+/).filter(Boolean).length
  return words ? Math.max(1, Math.round(words / 200)) : null
}

/**
 * The sender the app shows. Only a Super Admin's announcement can reach
 * everyone; one for chosen clubs may be a Champion's, and the page doesn't
 * load who wrote it, so it is left out (null) rather than guessed.
 */
export function appSender(a: Pick<AnnouncementRow, 'audience' | 'is_all_clubs'>): string | null {
  return a.audience === 'specific_clubs' && !a.is_all_clubs ? null : 'SUPER ADMIN'
}

/** Whether Gatekeepers get it at all. */
export const gatekeepersSeeIt = (audience: Audience) => audience !== 'champions'

// ── Priority help: only what the app really does ────────────────────────────

export const PRIORITY_HELP: Record<Priority, string> = {
  standard: 'No priority label in the app.',
  mandatory: 'Shows a MANDATORY label when opened in the app. The app doesn’t collect a sign-off.',
  urgent: 'Shows an URGENT label when opened in the app. Listed first on this page, but not in the app, and no phone alert is sent.',
}

// ── Title counter ───────────────────────────────────────────────────────────

/**
 * A guide, not a limit: titles have no maximum length. The app cuts a title
 * off after two lines, about this many characters on a pinned card.
 */
export const TITLE_GUIDE = 60
export const TITLE_LONG_HINT = 'The app may cut off a title this long.'

export function titleCount(title: string): { text: string; long: boolean } {
  const n = [...title.trim()].length
  return { text: `${n} character${n === 1 ? '' : 's'}`, long: n > TITLE_GUIDE }
}

// ── "Goes live on …" ────────────────────────────────────────────────────────

const when = (iso: string) =>
  `${formatOrgDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })}, ${formatOrgTime(iso, { hour: 'numeric', minute: '2-digit' })}`

/**
 * When the announcement starts and stops showing, from what is typed in the
 * form. Uses the same rules as saving (resolveSchedule), so the line never
 * promises a time the server would refuse.
 */
export function goLiveText(f: {
  mode: 'now' | 'later'
  publishDate: string
  publishTime: string
  hasExpiry: boolean
  expiryDate: string
  expiryTime: string
  /** Edit: the stored publication moment, and whether it is published. */
  existingPublishIso?: string | null
  published?: boolean
}, now: Date): string {
  if (f.mode === 'later' && !f.publishDate) return 'Choose a date to see when it goes live.'
  if (f.mode === 'later' && f.publishDate === orgDateOf(now) && !f.publishTime) return 'Choose a time to see when it goes live.'
  const r = resolveSchedule({
    mode: f.mode,
    publishDate: f.publishDate,
    publishTime: f.publishTime,
    expiryDate: f.hasExpiry ? f.expiryDate : null,
    expiryTime: f.hasExpiry && f.expiryDate ? f.expiryTime : null,
    existingPublishIso: f.existingPublishIso,
  }, now)
  if (!r.ok) return r.error

  const t = now.getTime()
  if (r.expiryIso && new Date(r.expiryIso).getTime() <= t) {
    return `Won’t show: its end date, ${when(r.expiryIso)} (Sri Lanka time), has passed.`
  }
  const asSoonAs = 'Goes live as soon as you publish'
  const start = f.mode === 'now' ? asSoonAs
    : new Date(r.publishIso).getTime() > t ? `Goes live on ${when(r.publishIso)}`
    : f.published ? `Live since ${when(r.publishIso)}`
    : asSoonAs
  if (f.hasExpiry && !r.expiryIso) return `${start}. Choose an expiry date to see when it stops showing.`
  const end = r.expiryIso ? `and stops showing on ${when(r.expiryIso)}` : 'with no end date'
  const zone = r.expiryIso || start !== asSoonAs ? ' (Sri Lanka time)' : ''
  return `${start}, ${end}${zone}.`
}

// ── Coming up ───────────────────────────────────────────────────────────────

/** Scheduled announcements (the Scheduled tab), soonest first. */
export function comingUp(rows: AnnouncementRow[], now: Date): AnnouncementRow[] {
  return rows
    .filter(a => announcementTab(a, now) === 'scheduled')
    .sort((a, b) => new Date(a.publish_date).getTime() - new Date(b.publish_date).getTime() || a.id.localeCompare(b.id))
}
