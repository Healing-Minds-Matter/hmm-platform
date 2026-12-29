// Champion Gatekeepers list (redesign step 4): the list's URL, its filter
// chips and the status badge colours. The filters work as before (page.tsx):
// q, status, cert and cstatus in the URL, and any change goes back to page 1.
// The quick view adds `gatekeeper=<id>` (withGatekeeperQuickView), which a
// filter change drops.

import { LIST_STATUSES } from '@/lib/cert-summary'
import { PERSON_CERT_STATUS_LABEL, type PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'
import { GATEKEEPERS_TEXT as T } from './text'

export const CHAMPION_GATEKEEPERS_PATH = '/champion/gatekeepers'

/** The list's filters, as given in the URL (not cleaned up, as before). */
export type ChampionGatekeeperParams = { q: string; status: string; cert: string; cstatus: string; page: number }

export function championGatekeeperParams(raw: { q?: string; status?: string; cert?: string; cstatus?: string; page?: string }): ChampionGatekeeperParams {
  return {
    q: raw.q ?? '',
    status: raw.status ?? '',
    cert: raw.cert ?? '',
    cstatus: raw.cstatus ?? '',
    page: Math.max(1, parseInt(raw.page ?? '1', 10) || 1),
  }
}

export const hasChampionGatekeeperFilters = (p: ChampionGatekeeperParams) => !!(p.q || p.status || p.cert || p.cstatus)

/** The list's URL with some filters changed; back to page 1 unless a page is given. */
export function championGatekeepersHref(p: ChampionGatekeeperParams, change: Partial<ChampionGatekeeperParams> = {}): string {
  const next = { ...p, page: 1, ...change }
  // "No certifications" has no status to filter by.
  if (change.cert === 'none') next.cstatus = ''
  const usp = new URLSearchParams()
  if (next.q) usp.set('q', next.q)
  if (next.status) usp.set('status', next.status)
  if (next.cert) usp.set('cert', next.cert)
  if (next.cstatus) usp.set('cstatus', next.cstatus)
  if (next.page > 1) usp.set('page', String(next.page))
  const qs = usp.toString()
  return qs ? `${CHAMPION_GATEKEEPERS_PATH}?${qs}` : CHAMPION_GATEKEEPERS_PATH
}

/** The status tabs, in order: All, then each person status. */
export const CHAMPION_GATEKEEPER_STATUSES: { value: string; label: string }[] = [
  { value: '', label: T.allStatuses },
  ...(Object.keys(PERSON_CERT_STATUS_LABEL) as PersonCertStatus[]).map(s => ({ value: s, label: PERSON_CERT_STATUS_LABEL[s] })),
]

export type ChampionFilterChip = { key: 'q' | 'status' | 'cert' | 'cstatus'; label: string; href: string }

/** One removable chip per filter in use. */
export function championGatekeeperChips(p: ChampionGatekeeperParams, types: { id: string; name: string }[]): ChampionFilterChip[] {
  const chips: ChampionFilterChip[] = []
  if (p.q) chips.push({ key: 'q', label: `“${p.q}”`, href: championGatekeepersHref(p, { q: '' }) })
  if (p.status) {
    const label = PERSON_CERT_STATUS_LABEL[p.status as PersonCertStatus] ?? p.status
    chips.push({ key: 'status', label, href: championGatekeepersHref(p, { status: '' }) })
  }
  if (p.cert) {
    const label = p.cert === 'none' ? T.noCertifications : types.find(t => t.id === p.cert)?.name ?? p.cert
    chips.push({ key: 'cert', label, href: championGatekeepersHref(p, { cert: '' }) })
  }
  if (p.cstatus) {
    const label = LIST_STATUSES.find(s => s.id === p.cstatus)?.label ?? p.cstatus
    chips.push({ key: 'cstatus', label, href: championGatekeepersHref(p, { cstatus: '' }) })
  }
  return chips
}

export type PillTone = 'ok' | 'warn' | 'err' | 'none'

/** Pill colours (the design's .pill p-ok / p-warn / p-err / p-none). */
export const PILL_TONE: Record<PillTone, string> = {
  ok: 'bg-hmm-ok-soft text-hmm-ok',
  warn: 'bg-hmm-warn-soft text-hmm-warn',
  err: 'bg-hmm-err-soft text-hmm-err',
  none: 'bg-hmm-none-soft text-hmm-none',
}

/** Pill colour for each person status, as in the Champion design ("No certifications" grey). */
export const CHAMPION_STATUS_TONE: Record<PersonCertStatus, PillTone> = { certified: 'ok', expiring_soon: 'warn', expired: 'err', none: 'none', inactive: 'none' }

export const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()
