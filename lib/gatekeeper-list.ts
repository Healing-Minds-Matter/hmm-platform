// Super Admin Gatekeepers list (portal redesign, Dec 2026): the filters kept
// in the URL, the links that change them and the removable chips. Pure, so the
// rules are tested. Unlike Champions, the page still asks the database for one
// page of Gatekeepers at a time (HMM-442), so filtering stays in page.tsx.

import { LIST_STATUSES, type CurrentCert } from '@/lib/cert-summary'
import { PERSON_CERT_STATUS_LABEL, type PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'

/** One Gatekeeper as the list and its quick-view panel show them. */
export type GatekeeperListRow = {
  id: string
  full_name: string
  email: string
  phone: string | null
  gatekeeper_code: string | null
  preferred_language: string | null
  is_active: boolean
  /** Why an inactive Gatekeeper was deactivated: 'manual' or 'club_deactivated'. */
  deactivation_reason: string | null
  status: PersonCertStatus
  /** Current certificates. */
  certs: CurrentCert[]
  club: { name: string; code: string | null; is_active: boolean } | null
  /** The club's active Champion, if any. */
  championName: string | null
}

export type GatekeeperListParams = {
  q: string
  /** '' for every status, or one person status (see personCertStatus). */
  status: PersonCertStatus | ''
  /** '' for every club, or a club id. */
  club: string
  /** '' for every Champion, or a Champion id (their club's Gatekeepers). */
  champion: string
  /** '' for any certification, 'none' for No certifications, or a certification type id. */
  cert: string
  /** '' for any status, or valid / expiring_soon / expired. */
  cstatus: string
  page: number
}

/** The status buttons, in order. */
export const GATEKEEPER_STATUSES: { value: PersonCertStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  ...(Object.keys(PERSON_CERT_STATUS_LABEL) as PersonCertStatus[]).map(s => ({ value: s, label: PERSON_CERT_STATUS_LABEL[s] })),
]

type RawParams = { q?: string; status?: string; club?: string; champion?: string; cert?: string; cstatus?: string; page?: string }

export function parseGatekeeperListParams(raw: RawParams): GatekeeperListParams {
  const cert = (raw.cert ?? '').trim()
  const status = raw.status && raw.status in PERSON_CERT_STATUS_LABEL ? raw.status as PersonCertStatus : ''
  return {
    q: (raw.q ?? '').trim(),
    status,
    club: (raw.club ?? '').trim(),
    champion: (raw.champion ?? '').trim(),
    cert,
    cstatus: LIST_STATUSES.some(s => s.id === raw.cstatus) && cert !== 'none' ? raw.cstatus! : '',
    page: Math.max(1, parseInt(raw.page ?? '1', 10) || 1),
  }
}

/** True when any filter or search is in use. */
export function hasGatekeeperFilters(p: GatekeeperListParams): boolean {
  return !!(p.q || p.status || p.club || p.champion || p.cert || p.cstatus)
}

/** The list's URL with some params changed. Empty values are left out; any change goes back to page 1 unless a page is given. */
export function gatekeeperListHref(p: GatekeeperListParams, change: Partial<GatekeeperListParams> = {}): string {
  const next = { ...p, page: 1, ...change }
  // "No certifications" has no status to filter by.
  if (next.cert === 'none') next.cstatus = ''
  const usp = new URLSearchParams()
  if (next.q) usp.set('q', next.q)
  if (next.club) usp.set('club', next.club)
  if (next.status) usp.set('status', next.status)
  if (next.champion) usp.set('champion', next.champion)
  if (next.cert) usp.set('cert', next.cert)
  if (next.cstatus) usp.set('cstatus', next.cstatus)
  if (next.page > 1) usp.set('page', String(next.page))
  const qs = usp.toString()
  return qs ? `/super-admin/gatekeepers?${qs}` : '/super-admin/gatekeepers'
}

export type GatekeeperFilterChip = { key: 'q' | 'status' | 'club' | 'champion' | 'cert' | 'cstatus'; label: string; href: string }

/** One removable chip per filter in use. Names come from the loaded clubs, Champions and certification types. */
export function gatekeeperFilterChips(
  p: GatekeeperListParams,
  clubs: { id: string; name: string }[],
  champions: { id: string; full_name: string }[],
  types: { id: string; name: string }[],
): GatekeeperFilterChip[] {
  const chips: GatekeeperFilterChip[] = []
  if (p.q) chips.push({ key: 'q', label: `“${p.q}”`, href: gatekeeperListHref(p, { q: '' }) })
  if (p.status) chips.push({ key: 'status', label: PERSON_CERT_STATUS_LABEL[p.status], href: gatekeeperListHref(p, { status: '' }) })
  if (p.club) chips.push({ key: 'club', label: clubs.find(c => c.id === p.club)?.name ?? 'Unknown club', href: gatekeeperListHref(p, { club: '' }) })
  if (p.champion) {
    const label = champions.find(c => c.id === p.champion)?.full_name ?? 'Unknown champion'
    chips.push({ key: 'champion', label, href: gatekeeperListHref(p, { champion: '' }) })
  }
  if (p.cert) {
    const label = p.cert === 'none' ? 'No certifications' : types.find(t => t.id === p.cert)?.name ?? 'Unknown certification'
    chips.push({ key: 'cert', label, href: gatekeeperListHref(p, { cert: '' }) })
  }
  if (p.cstatus) {
    const label = LIST_STATUSES.find(s => s.id === p.cstatus)?.label ?? p.cstatus
    chips.push({ key: 'cstatus', label, href: gatekeeperListHref(p, { cstatus: '' }) })
  }
  return chips
}

/** Preferred language names (the codes in lib/validation/gatekeeper.ts). */
export const LANGUAGE_LABEL: Record<string, string> = { en: 'English', si: 'Sinhala', ta: 'Tamil' }
export const languageLabel = (code: string | null | undefined): string => (code ? LANGUAGE_LABEL[code] ?? code : 'Not on file')

/** The list's URL with the quick-view panel open on a Gatekeeper (`gatekeeper=<id>`), or closed with null. */
export function withGatekeeperQuickView(href: string, gatekeeperId: string | null): string {
  const [path, qs = ''] = href.split('?')
  const usp = new URLSearchParams(qs)
  if (gatekeeperId) usp.set('gatekeeper', gatekeeperId)
  else usp.delete('gatekeeper')
  const out = usp.toString()
  return out ? `${path}?${out}` : path
}
