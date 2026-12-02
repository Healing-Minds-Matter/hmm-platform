// Super Admin Clubs list (portal redesign, Dec 2026): search, status, district
// and sort filters, kept in the URL, and paging. Pure, so the rules are tested.
// The page loads every club with its figures, then filters, sorts and pages
// here: sorting by gatekeepers or certified % needs every club's numbers.

import { MALDIVES, provinceOf } from '@/lib/districts'

export type ClubListRow = {
  id: string
  name: string
  club_code: string | null
  location: string
  district: string | null
  is_active: boolean
  created_at: string
  /** Active Champions' names, A–Z. */
  champions: string[]
  /** Active Gatekeepers. */
  gatekeepers: number
  /** Active Champions and Gatekeepers holding a current certificate (valid or expiring soon). */
  certified: number
  /** Active Champions and Gatekeepers. */
  people: number
  // Quick-view panel (same rules as the club page):
  /** Every Gatekeeper in the club, active or not. */
  allGatekeepers: number
  /** Active Champions and Gatekeepers whose certification status is expiring soon (within 90 days). */
  expiringSoon: number
  /** Events for the club or for all clubs, not cancelled, still to start. */
  upcomingEvents: number
  contact_email: string | null
  contact_phone: string | null
}

export type ClubStatus = 'all' | 'active' | 'paused'
export type ClubSort = 'newest' | 'name' | 'gatekeepers' | 'certified'
export type ClubView = 'table' | 'cards'

export type ClubListParams = {
  q: string
  status: ClubStatus
  /** '' for every district, NO_DISTRICT for clubs without one, or a district name. */
  district: string
  sort: ClubSort
  page: number
  view: ClubView
}

export const CLUB_PAGE_SIZE = 10
/** URL value for "No district set". */
export const NO_DISTRICT = 'none'

export const CLUB_SORTS: { value: ClubSort; label: string }[] = [
  // Newest first stays the default (testing sheet row 16).
  { value: 'newest', label: 'Newest first' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'gatekeepers', label: 'Most gatekeepers' },
  { value: 'certified', label: 'Lowest certified %' },
]

type RawParams = { q?: string; status?: string; district?: string; sort?: string; page?: string; view?: string }

export function parseClubListParams(raw: RawParams): ClubListParams {
  // Old links used status=inactive; that is "Paused" now.
  const status: ClubStatus = raw.status === 'active' ? 'active' : raw.status === 'paused' || raw.status === 'inactive' ? 'paused' : 'all'
  const sort = CLUB_SORTS.some(s => s.value === raw.sort) ? (raw.sort as ClubSort) : 'newest'
  return {
    q: (raw.q ?? '').trim(),
    status,
    district: (raw.district ?? '').trim(),
    sort,
    page: Math.max(1, parseInt(raw.page ?? '1', 10) || 1),
    view: raw.view === 'cards' ? 'cards' : 'table',
  }
}

/** Certified share of a club's active Champions and Gatekeepers, or null with no one to count. */
export function certifiedPct(r: Pick<ClubListRow, 'certified' | 'people'>): number | null {
  return r.people > 0 ? Math.round((r.certified / r.people) * 100) : null
}

export function filterClubs(rows: ClubListRow[], p: Pick<ClubListParams, 'q' | 'status' | 'district'>): ClubListRow[] {
  const q = p.q.toLowerCase()
  return rows.filter(r =>
    (!q || [r.name, r.club_code ?? '', r.location, r.district ?? ''].some(v => v.toLowerCase().includes(q))) &&
    (p.status === 'all' || (p.status === 'active') === r.is_active) &&
    (!p.district || (p.district === NO_DISTRICT ? !r.district : r.district === p.district)),
  )
}

const byName = (a: ClubListRow, b: ClubListRow) => a.name.localeCompare(b.name)

export function sortClubs(rows: ClubListRow[], sort: ClubSort): ClubListRow[] {
  const list = [...rows]
  if (sort === 'name') return list.sort(byName)
  if (sort === 'gatekeepers') return list.sort((a, b) => b.gatekeepers - a.gatekeepers || byName(a, b))
  if (sort === 'certified') {
    // Lowest first. Paused clubs and clubs with no one to count go last.
    const key = (r: ClubListRow) => (r.is_active ? certifiedPct(r) : null) ?? Infinity
    return list.sort((a, b) => key(a) - key(b) || byName(a, b))
  }
  // Newest first; id breaks ties so paging is stable.
  return list.sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id))
}

export type ClubPage = { rows: ClubListRow[]; page: number; pages: number; total: number; from: number; to: number }

export function pageClubs(rows: ClubListRow[], page: number, size = CLUB_PAGE_SIZE): ClubPage {
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const p = Math.min(Math.max(1, page), pages)
  const start = (p - 1) * size
  const slice = rows.slice(start, start + size)
  return { rows: slice, page: p, pages, total: rows.length, from: slice.length ? start + 1 : 0, to: start + slice.length }
}

/** Page buttons: all of them up to 7, otherwise first, last and the current ±1, with gaps. */
export function pageNumbers(page: number, pages: number): (number | 'gap')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const out: (number | 'gap')[] = []
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) out.push(i)
    else if (out[out.length - 1] !== 'gap') out.push('gap')
  }
  return out
}

export type DistrictOption = { value: string; label: string; count: number }

/** District filter choices: districts clubs are in (A–Z, with counts), then "No district set" when any club has none. */
export function districtOptions(rows: ClubListRow[]): DistrictOption[] {
  const counts = new Map<string, number>()
  let none = 0
  for (const r of rows) {
    if (r.district) counts.set(r.district, (counts.get(r.district) ?? 0) + 1)
    else none++
  }
  const opts = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([d, n]) => ({ value: d, label: d, count: n }))
  if (none) opts.push({ value: NO_DISTRICT, label: 'No district set', count: none })
  return opts
}

/** The list's URL with some params changed. Default values are left out; any change goes back to page 1 unless a page is given. */
export function clubListHref(p: ClubListParams, change: Partial<ClubListParams> = {}): string {
  const next = { ...p, page: 1, ...change }
  const usp = new URLSearchParams()
  if (next.q) usp.set('q', next.q)
  if (next.status !== 'all') usp.set('status', next.status)
  if (next.district) usp.set('district', next.district)
  if (next.sort !== 'newest') usp.set('sort', next.sort)
  if (next.page > 1) usp.set('page', String(next.page))
  if (next.view === 'cards') usp.set('view', 'cards')
  const qs = usp.toString()
  return qs ? `/super-admin/clubs?${qs}` : '/super-admin/clubs'
}

export type FilterChip = { key: 'q' | 'status' | 'district'; label: string; href: string }

/** One removable chip per filter in use. */
export function filterChips(p: ClubListParams): FilterChip[] {
  const chips: FilterChip[] = []
  if (p.q) chips.push({ key: 'q', label: `“${p.q}”`, href: clubListHref(p, { q: '' }) })
  if (p.status !== 'all') chips.push({ key: 'status', label: p.status === 'active' ? 'Active' : 'Paused', href: clubListHref(p, { status: 'all' }) })
  if (p.district) chips.push({ key: 'district', label: p.district === NO_DISTRICT ? 'No district set' : p.district, href: clubListHref(p, { district: '' }) })
  return chips
}

/** The list's URL with the quick-view panel open on a club (`club=<id>`), or closed with null. */
export function withQuickView(href: string, clubId: string | null): string {
  const [path, qs = ''] = href.split('?')
  const usp = new URLSearchParams(qs)
  if (clubId) usp.set('club', clubId)
  else usp.delete('club')
  const out = usp.toString()
  return out ? `${path}?${out}` : path
}

/** "Kalutara, Western Province", "Maldives", or null when the club has no district. */
export function clubPlace(district: string | null): string | null {
  if (!district) return null
  if (district === MALDIVES) return MALDIVES
  const province = provinceOf(district)
  return province ? `${district}, ${province} Province` : district
}
