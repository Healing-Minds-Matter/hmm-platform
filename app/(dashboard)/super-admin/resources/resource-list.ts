// Resources list rules for the redesigned Super Admin page (portal redesign,
// Dec 2026, HMM-340). Pure functions, so they are unit-tested
// (resource-list.test.ts) and shared by the list, the detail page and their
// parts.
//
// - Status: a draft is Draft; a published resource is Scheduled while its
//   publication date is still ahead (Sri Lanka's date, lib/org-date.ts),
//   else Live. Same rule as the database's read rules for Champions and
//   Gatekeepers (migration 20261007000000).
// - Search: by title, as today. Type and category filters as today.
// - Order: by publication date, newest first unless "oldest" is chosen (the
//   prototype's sortable Published column); then newest added; id breaks ties.

import { formatPublicationDate } from './publication-message'

export type ResourceType = 'video' | 'article' | 'document' | 'other'
export type ResourceStatus = 'live' | 'scheduled' | 'draft'
export type SortOrder = 'newest' | 'oldest'
export type TypeFilter = '' | 'video' | 'document' | 'article'

export type ResourceListRow = {
  id: string
  title: string
  type: string
  category: string | null
  status: string
  publication_date: string
  created_at: string
  /** The stored file's path, or an external link (http/https), or null. */
  content_url: string | null
  has_text: boolean
  duration_seconds: number | null
  estimated_completion: string | null
  /** A link that opens the resource: the external URL, or a 1-hour signed link to the private file. */
  link: string | null
}

export type ListParams = { q: string; type: TypeFilter; category: string; sort: SortOrder }

const TYPE_FILTERS: TypeFilter[] = ['video', 'document', 'article']

export const BASE = '/super-admin/resources'

export function parseListParams(raw: { q?: string | null; type?: string | null; category?: string | null; sort?: string | null }): ListParams {
  return {
    q: (raw.q ?? '').trim(),
    type: TYPE_FILTERS.find(t => t === raw.type) ?? '',
    category: (raw.category ?? '').trim(),
    sort: raw.sort === 'oldest' ? 'oldest' : 'newest',
  }
}

/** The list's URL for these filters; the same parameter names as today's page. */
export function listHref(p: ListParams): string {
  const usp = new URLSearchParams()
  if (p.q) usp.set('q', p.q)
  if (p.category) usp.set('category', p.category)
  if (p.sort === 'oldest') usp.set('sort', 'oldest')
  if (p.type) usp.set('type', p.type)
  const qs = usp.toString()
  return qs ? `${BASE}?${qs}` : BASE
}

export function isExternalUrl(value: string | null | undefined): boolean {
  return !!value && /^https?:\/\//i.test(value)
}

export function resourceStatus(r: { status: string; publication_date: string }, today: string): ResourceStatus {
  if (r.status === 'draft') return 'draft'
  return r.publication_date > today ? 'scheduled' : 'live'
}

export function sortResources<T extends Pick<ResourceListRow, 'id' | 'publication_date' | 'created_at'>>(rows: T[], sort: SortOrder): T[] {
  const dir = sort === 'oldest' ? 1 : -1
  return [...rows].sort((a, b) =>
    dir * a.publication_date.localeCompare(b.publication_date)
    || dir * a.created_at.localeCompare(b.created_at)
    || a.id.localeCompare(b.id))
}

/** Search (title only), type and category, in the chosen order. */
export function filterResources<T extends ResourceListRow>(rows: T[], p: ListParams): T[] {
  const q = p.q.toLowerCase()
  return sortResources(rows.filter(r =>
    (!q || r.title.toLowerCase().includes(q))
    && (!p.type || r.type === p.type)
    && (!p.category || (r.category ?? '').trim() === p.category)), p.sort)
}

/** How many resources each type tab holds; from every resource, not narrowed by the filters (as today). */
export function typeCounts(rows: Pick<ResourceListRow, 'type'>[]): Record<TypeFilter, number> {
  const counts: Record<TypeFilter, number> = { '': rows.length, video: 0, document: 0, article: 0 }
  for (const r of rows) if (r.type === 'video' || r.type === 'document' || r.type === 'article') counts[r.type]++
  return counts
}

/** The categories in use, A to Z, with how many resources each has (the category filter's options). */
export function categoryOptions(rows: Pick<ResourceListRow, 'category'>[]): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const r of rows) {
    const c = r.category?.trim()
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name))
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** The header's count line, from the real list, e.g. "12 resources · 4 videos · 5 documents · 3 articles". */
export function countLine(rows: Pick<ResourceListRow, 'type'>[]): string {
  const c = typeCounts(rows)
  return [
    plural(rows.length, 'resource', 'resources'),
    plural(c.video, 'video', 'videos'),
    plural(c.document, 'document', 'documents'),
    plural(c.article, 'article', 'articles'),
  ].join(' · ')
}

/** "Showing 3 of 12 resources · newest first" under the list. */
export function showingLine(shown: number, total: number, sort: SortOrder): string {
  return `Showing ${shown} of ${plural(total, 'resource', 'resources')} · ${sort === 'oldest' ? 'oldest' : 'newest'} first`
}

/** A stored file's extension in capitals ("PDF"), or null for a link or no file. */
export function fileExt(contentUrl: string | null | undefined): string | null {
  if (!contentUrl || isExternalUrl(contentUrl)) return null
  const name = contentUrl.split('/').pop() ?? ''
  return name.includes('.') ? (name.split('.').pop() ?? '').toUpperCase() || null : null
}

/** Seconds as m:ss (or h:mm:ss). */
export function clock(seconds: number): string {
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/**
 * The Length column, only from stored data (never a guess): a video's
 * measured length (uploaded videos only), a document's file type, an
 * article's estimated completion as entered. Otherwise "Link", "Text" or "—".
 */
export function lengthLabel(r: Pick<ResourceListRow, 'type' | 'content_url' | 'has_text' | 'duration_seconds' | 'estimated_completion'>): string {
  if (r.type === 'video') return r.duration_seconds ? clock(r.duration_seconds) : isExternalUrl(r.content_url) ? 'Link' : '—'
  if (r.type === 'article') return r.estimated_completion?.trim() || (r.has_text ? 'Text' : r.content_url ? 'Link' : '—')
  return fileExt(r.content_url) ?? (isExternalUrl(r.content_url) ? 'Link' : '—')
}

export const TYPE_LABEL: Record<string, string> = { video: 'Video', article: 'Article', document: 'Document', other: 'Other' }
export const TYPE_PLURAL: Record<TypeFilter, string> = { '': 'All', video: 'Videos', document: 'Documents', article: 'Articles' }
export const STATUS_LABEL: Record<ResourceStatus, string> = { live: 'Live', scheduled: 'Scheduled', draft: 'Draft' }

export const typeLabel = (type: string) => TYPE_LABEL[type] ?? type

/** The publication line used on the detail page. */
export function publicationNote(status: ResourceStatus, date: string): string {
  const d = formatPublicationDate(date)
  if (status === 'live') return `Live since ${d}. To hide it, edit it and choose Move to Draft; nothing is deleted.`
  if (status === 'scheduled') return `Scheduled. Hidden until ${d}, then live automatically.`
  return 'Draft. Champions and Gatekeepers can’t see it until you publish.'
}
