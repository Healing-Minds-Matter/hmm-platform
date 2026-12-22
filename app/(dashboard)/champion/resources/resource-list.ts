// Champion Learning Resources: the list rules (Champion redesign 14; design:
// the prototype's Resources page). A Champion copy of the Super Admin page's
// rules (super-admin/resources/resource-list.ts), read-only. Pure functions,
// unit-tested in resources.test.ts.
//
// - Which resources: whatever the database lets the Champion read (published,
//   visible to Champions, go-live date reached, not deleted); page.tsx also
//   asks for published ones only, as before.
// - Search: the whole typed phrase, ignoring case, in the title, category or
//   description (not the article text, not tags).
// - Type and category filters as before; the type counts are over every
//   resource, not narrowed by the other filters (as before).
// - Order: by publication date, newest first unless "oldest" is chosen, so the
//   order matches the Published date shown; then newest added; id breaks ties.

export type SortOrder = 'newest' | 'oldest'
export type TypeFilter = '' | 'video' | 'document' | 'article'
export type ViewMode = 'list' | 'cards'

export type ChampionResource = {
  id: string
  title: string
  description: string | null
  type: string
  category: string | null
  publication_date: string
  created_at: string
  /** The stored file's path, or an external link (http/https), or null. */
  content_url: string | null
  has_text: boolean
  /** Opens the resource, as before: the external link as it is, or a 1-hour signed link to the private file. */
  link: string | null
}

export type ListParams = { q: string; type: TypeFilter; category: string; sort: SortOrder; view: ViewMode }

export const BASE = '/champion/resources'
const TYPE_FILTERS: TypeFilter[] = ['video', 'document', 'article']

export function parseListParams(raw: { q?: string | null; type?: string | null; category?: string | null; sort?: string | null; view?: string | null }): ListParams {
  return {
    q: (raw.q ?? '').trim(),
    type: TYPE_FILTERS.find(t => t === raw.type) ?? '',
    category: (raw.category ?? '').trim(),
    sort: raw.sort === 'oldest' ? 'oldest' : 'newest',
    view: raw.view === 'cards' ? 'cards' : 'list',
  }
}

/** The list's URL: today's parameter names (q, type, category, sort), plus view=cards. */
export function listHref(p: ListParams): string {
  const usp = new URLSearchParams()
  if (p.q) usp.set('q', p.q)
  if (p.category) usp.set('category', p.category)
  if (p.sort === 'oldest') usp.set('sort', 'oldest')
  if (p.type) usp.set('type', p.type)
  if (p.view === 'cards') usp.set('view', 'cards')
  const qs = usp.toString()
  return qs ? `${BASE}?${qs}` : BASE
}

export function isExternalUrl(value: string | null | undefined): boolean {
  return !!value && /^https?:\/\//i.test(value)
}

/** The search: the whole phrase, ignoring case, in the title, category or description. */
export function matchesSearch(r: Pick<ChampionResource, 'title' | 'category' | 'description'>, q: string): boolean {
  const phrase = q.trim().toLowerCase()
  if (!phrase) return true
  return [r.title, r.category ?? '', r.description ?? ''].some(field => field.toLowerCase().includes(phrase))
}

export function sortResources<T extends Pick<ChampionResource, 'id' | 'publication_date' | 'created_at'>>(rows: T[], sort: SortOrder): T[] {
  const dir = sort === 'oldest' ? 1 : -1
  return [...rows].sort((a, b) =>
    dir * a.publication_date.localeCompare(b.publication_date)
    || dir * a.created_at.localeCompare(b.created_at)
    || a.id.localeCompare(b.id))
}

/** Search, type and category, in the chosen order. */
export function filterResources<T extends ChampionResource>(rows: T[], p: ListParams): T[] {
  return sortResources(rows.filter(r =>
    matchesSearch(r, p.q)
    && (!p.type || r.type === p.type)
    && (!p.category || (r.category ?? '').trim() === p.category)), p.sort)
}

/** How many resources each type button holds, over every resource (as before). */
export function typeCounts(rows: Pick<ChampionResource, 'type'>[]): Record<TypeFilter, number> {
  const counts: Record<TypeFilter, number> = { '': rows.length, video: 0, document: 0, article: 0 }
  for (const r of rows) if (r.type === 'video' || r.type === 'document' || r.type === 'article') counts[r.type]++
  return counts
}

/** The categories in use, A to Z, with how many resources each has. */
export function categoryOptions(rows: Pick<ChampionResource, 'category'>[]): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const r of rows) {
    const c = r.category?.trim()
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name))
}

/** "Showing 3 of 12 resources" under the list. */
export function showingLine(shown: number, total: number): string {
  return `Showing ${shown} of ${total} ${total === 1 ? 'resource' : 'resources'}`
}

/** A stored file's extension in capitals ("PDF"), or null for a link or no file. */
export function fileExt(contentUrl: string | null | undefined): string | null {
  if (!contentUrl || isExternalUrl(contentUrl)) return null
  const name = contentUrl.split('/').pop() ?? ''
  return name.includes('.') ? (name.split('.').pop() ?? '').toUpperCase() || null : null
}

/** The Format, only from stored data: a file's type, "Link", "Text" for an article's own text, else "—". */
export function formatLabel(r: Pick<ChampionResource, 'type' | 'content_url' | 'has_text'>): string {
  const ext = fileExt(r.content_url)
  if (ext) return ext
  if (isExternalUrl(r.content_url)) return 'Link'
  if (r.type === 'article' && r.has_text) return 'Text'
  return '—'
}

export const TYPE_LABEL: Record<string, string> = { video: 'Video', article: 'Article', document: 'Document', other: 'Other' }
export const TYPE_PLURAL: Record<TypeFilter, string> = { '': 'All', video: 'Videos', document: 'Documents', article: 'Articles' }
export const typeLabel = (type: string) => TYPE_LABEL[type] ?? type

/** The open action's word, as before: Preview (video), Read (article), Download (the rest). */
export function openLabel(type: string): string {
  return type === 'video' ? 'Preview' : type === 'article' ? 'Read' : 'Download'
}

/** "5 Dec 2026" (en-GB), for a YYYY-MM-DD date. */
export function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
}

/** "More resources" on a resource's page: up to 3 others, same category first, then same type (newest first). */
export function moreResources<T extends ChampionResource>(r: T, all: T[]): T[] {
  const others = sortResources(all.filter(x => x.id !== r.id), 'newest')
  const cat = (r.category ?? '').trim()
  const sameCat = cat ? others.filter(x => (x.category ?? '').trim() === cat) : []
  const sameType = others.filter(x => !sameCat.includes(x) && x.type === r.type)
  return [...sameCat, ...sameType].slice(0, 3)
}
