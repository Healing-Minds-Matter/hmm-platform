// Super Admin Champions list (portal redesign, Dec 2026): search, status, club
// and certification filters, kept in the URL, and paging. Pure, so the rules
// are tested. The page loads every Champion with their figures, then filters
// and pages here, like the Clubs list (lib/club-list.ts).

import { LIST_STATUSES, matchesCertFilter, type CurrentCert } from '@/lib/cert-summary'

export type ChampionListRow = {
  id: string
  full_name: string
  email: string
  phone: string | null
  title: string | null
  is_active: boolean
  /** Why an inactive Champion was deactivated: 'manual' or 'club_deactivated'. */
  deactivation_reason: string | null
  created_at: string
  club: { id: string; name: string; district: string | null; is_active: boolean } | null
  /** Active Gatekeepers in the Champion's club (0 with no club). */
  gatekeepers: number
  /** Current certificates. */
  certs: CurrentCert[]
  // Quick-view panel, about the Champion's club (same rules as the Clubs list):
  /** Every Gatekeeper in the club, active or not. */
  clubGatekeepers: number
  /** The club's active Champions and Gatekeepers holding a current certificate (valid or expiring soon). */
  clubCertified: number
  /** The club's active Champions and Gatekeepers. */
  clubPeople: number
}

export type ChampionStatus = 'all' | 'active' | 'inactive'

export type ChampionListParams = {
  q: string
  status: ChampionStatus
  /** '' for every club, NO_CLUB for Champions without one, or a club id. */
  club: string
  /** '' for any certification, 'none' for No certifications, or a certification type id. */
  cert: string
  /** '' for any status, or valid / expiring_soon / expired. */
  cstatus: string
  page: number
}

export const CHAMPION_PAGE_SIZE = 10
/** URL value for "No club assigned". */
export const NO_CLUB = 'none'

type RawParams = { q?: string; status?: string; club?: string; cert?: string; cstatus?: string; page?: string }

export function parseChampionListParams(raw: RawParams): ChampionListParams {
  const cert = (raw.cert ?? '').trim()
  const cstatus = LIST_STATUSES.some(s => s.id === raw.cstatus) && cert !== 'none' ? raw.cstatus! : ''
  return {
    q: (raw.q ?? '').trim(),
    status: raw.status === 'active' || raw.status === 'inactive' ? raw.status : 'all',
    club: (raw.club ?? '').trim(),
    cert,
    cstatus,
    page: Math.max(1, parseInt(raw.page ?? '1', 10) || 1),
  }
}

/** Matches by name or email, status, club and certification. Newest first; id breaks ties so paging is stable. */
export function filterChampions(rows: ChampionListRow[], p: Omit<ChampionListParams, 'page'>): ChampionListRow[] {
  const q = p.q.toLowerCase()
  return rows
    .filter(r =>
      (!q || r.full_name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)) &&
      (p.status === 'all' || (p.status === 'active') === r.is_active) &&
      (!p.club || (p.club === NO_CLUB ? !r.club : r.club?.id === p.club)) &&
      ((!p.cert && !p.cstatus) || matchesCertFilter(r.certs, p.cert || undefined, p.cstatus || undefined)),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id))
}

export type ChampionPage = { rows: ChampionListRow[]; page: number; pages: number; total: number; from: number; to: number }

export function pageChampions(rows: ChampionListRow[], page: number, size = CHAMPION_PAGE_SIZE): ChampionPage {
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const p = Math.min(Math.max(1, page), pages)
  const start = (p - 1) * size
  const slice = rows.slice(start, start + size)
  return { rows: slice, page: p, pages, total: rows.length, from: slice.length ? start + 1 : 0, to: start + slice.length }
}

export type ClubOption = { value: string; label: string; count: number }

/** Club filter choices: every club A–Z with how many Champions it has, then "No club assigned" when any Champion has none. */
export function clubOptions(clubs: { id: string; name: string }[], rows: ChampionListRow[]): ClubOption[] {
  const counts = new Map<string, number>()
  let none = 0
  for (const r of rows) {
    if (r.club) counts.set(r.club.id, (counts.get(r.club.id) ?? 0) + 1)
    else none++
  }
  const opts = [...clubs]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(c => ({ value: c.id, label: c.name, count: counts.get(c.id) ?? 0 }))
  if (none) opts.push({ value: NO_CLUB, label: 'No club assigned', count: none })
  return opts
}

/** The list's URL with some params changed. Default values are left out; any change goes back to page 1 unless a page is given. */
export function championListHref(p: ChampionListParams, change: Partial<ChampionListParams> = {}): string {
  const next = { ...p, page: 1, ...change }
  // "No certifications" has no status to filter by.
  if (next.cert === 'none') next.cstatus = ''
  const usp = new URLSearchParams()
  if (next.q) usp.set('q', next.q)
  if (next.status !== 'all') usp.set('status', next.status)
  if (next.club) usp.set('club', next.club)
  if (next.cert) usp.set('cert', next.cert)
  if (next.cstatus) usp.set('cstatus', next.cstatus)
  if (next.page > 1) usp.set('page', String(next.page))
  const qs = usp.toString()
  return qs ? `/super-admin/champions?${qs}` : '/super-admin/champions'
}

export type ChampionFilterChip = { key: 'q' | 'status' | 'club' | 'cert' | 'cstatus'; label: string; href: string }

/** One removable chip per filter in use. Names come from the loaded clubs and certification types. */
export function championFilterChips(
  p: ChampionListParams,
  clubs: { id: string; name: string }[],
  types: { id: string; name: string }[],
): ChampionFilterChip[] {
  const chips: ChampionFilterChip[] = []
  if (p.q) chips.push({ key: 'q', label: `“${p.q}”`, href: championListHref(p, { q: '' }) })
  if (p.status !== 'all') chips.push({ key: 'status', label: p.status === 'active' ? 'Active' : 'Inactive', href: championListHref(p, { status: 'all' }) })
  if (p.club) {
    const label = p.club === NO_CLUB ? 'No club assigned' : clubs.find(c => c.id === p.club)?.name ?? 'Unknown club'
    chips.push({ key: 'club', label, href: championListHref(p, { club: '' }) })
  }
  if (p.cert) {
    const label = p.cert === 'none' ? 'No certifications' : types.find(t => t.id === p.cert)?.name ?? 'Unknown certification'
    chips.push({ key: 'cert', label, href: championListHref(p, { cert: '' }) })
  }
  if (p.cstatus) {
    const label = LIST_STATUSES.find(s => s.id === p.cstatus)?.label ?? p.cstatus
    chips.push({ key: 'cstatus', label, href: championListHref(p, { cstatus: '' }) })
  }
  return chips
}

/** The list's URL with the quick-view panel open on a Champion (`champion=<id>`), or closed with null. */
export function withChampionQuickView(href: string, championId: string | null): string {
  const [path, qs = ''] = href.split('?')
  const usp = new URLSearchParams(qs)
  if (championId) usp.set('champion', championId)
  else usp.delete('champion')
  const out = usp.toString()
  return out ? `${path}?${out}` : path
}

/** Certified share of the club's active Champions and Gatekeepers, or null with no club or no one to count. */
export function clubCertifiedPct(r: Pick<ChampionListRow, 'club' | 'clubCertified' | 'clubPeople'>): number | null {
  return r.club && r.clubPeople > 0 ? Math.round((r.clubCertified / r.clubPeople) * 100) : null
}

/** "Marcus Chen" + "MSW" -> "Marcus Chen, MSW". */
export function championDisplayName(fullName: string, title: string | null): string {
  return title ? `${fullName}, ${title}` : fullName
}
