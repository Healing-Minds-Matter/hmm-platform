// The columns of the Super Admin list downloads (HMM-164). Each file is
// written out by the shared, formula-safe CSV writer (lib/csv.ts, Review
// Finding 13b), so a name or phone number starting with = + - @ opens as text.

import { certChipText, listStatusOf, LIST_STATUSES, type CurrentCert } from '@/lib/cert-summary'
import { PERSON_CERT_STATUS_LABEL, type PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'

export type ExportList = 'clubs' | 'champions' | 'gatekeepers'
export type CsvRows = (string | number)[][]

/** What each list may be filtered by: the same names as its page's address (?q=…&club=…). */
export const EXPORT_FILTER_KEYS: Record<ExportList, readonly string[]> = {
  clubs: ['q', 'status', 'district', 'sort'],
  champions: ['q', 'club', 'status', 'cert', 'cstatus'],
  gatekeepers: ['q', 'club', 'status', 'champion', 'cert', 'cstatus'],
}

const MAX_FILTER_LENGTH = 200

/**
 * The filters a request sent, kept only if they belong to the list and are
 * text. Anything else (numbers, objects, unknown names) is dropped, so a
 * forged request can't add conditions of its own.
 */
export function cleanExportFilters(list: ExportList, raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const key of EXPORT_FILTER_KEYS[list]) {
    const value = (raw as Record<string, unknown>)[key]
    if (typeof value !== 'string') continue
    const trimmed = value.trim().slice(0, MAX_FILTER_LENGTH)
    if (trimmed) out[key] = trimmed
  }
  return out
}

export function isExportList(value: unknown): value is ExportList {
  return value === 'clubs' || value === 'champions' || value === 'gatekeepers'
}

/** e.g. gatekeepers-export-2026-12-08.csv (date in Sri Lanka). */
export function exportFileName(list: ExportList, today: string): string {
  return `${list}-export-${today}.csv`
}

// ── Clubs ────────────────────────────────────────────────────────────────────
export type ClubExportRow = {
  name: string
  club_code: string | null
  location: string
  district: string | null
  is_active: boolean
  gatekeepers: number
  champions: string
  certified_pct: number | null
}

// The redesigned Clubs list calls an inactive club "Paused".
export function clubsCsvRows(rows: ClubExportRow[]): CsvRows {
  return [
    ['Club Name', 'Club Code', 'Location', 'District', 'Status', 'Gatekeepers', 'Assigned Champions', 'Certification Readiness (%)'],
    ...rows.map(r => [
      r.name,
      r.club_code ?? '',
      r.location,
      r.district ?? '',
      r.is_active ? 'Active' : 'Paused',
      r.gatekeepers,
      r.champions,
      r.certified_pct === null ? '' : r.certified_pct,
    ]),
  ]
}

// ── Champions ────────────────────────────────────────────────────────────────
export type ChampionExportRow = {
  full_name: string
  email: string
  phone: string | null
  title: string | null
  club_name: string
  gatekeepers: number
  is_active: boolean
}

export function championsCsvRows(rows: ChampionExportRow[]): CsvRows {
  return [
    ['Full Name', 'Email', 'Phone', 'Title', 'Assigned Club', 'Gatekeepers in Club', 'Status'],
    ...rows.map(r => [
      r.full_name,
      r.email,
      r.phone ?? '',
      r.title ?? '',
      r.club_name,
      r.gatekeepers,
      r.is_active ? 'Active' : 'Inactive',
    ]),
  ]
}

// ── Gatekeepers ──────────────────────────────────────────────────────────────
export type GatekeeperExportRow = {
  full_name: string
  email: string
  phone: string | null
  gatekeeper_code: string | null
  club_name: string | null
  club_code: string | null
  champions: string
  is_active: boolean
  cert_status: PersonCertStatus
  certifications: string
}

const LIST_STATUS_LABEL = Object.fromEntries(LIST_STATUSES.map(s => [s.id, s.label])) as Record<string, string>

/** "First Aid (Valid; Until 3 Mar 2027); Safeguarding (Expired; Expired 1 Jan 2026)", by type name. */
export function certificationsCell(certs: CurrentCert[], typeNames: Map<string, string>, today: string): string {
  return certs
    .map(c => ({ name: typeNames.get(c.type_id) ?? 'Unknown type', c }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, c }) => `${name} (${LIST_STATUS_LABEL[listStatusOf(c.status)]}; ${certChipText(c, today)})`)
    .join('; ')
}

export function gatekeepersCsvRows(rows: GatekeeperExportRow[]): CsvRows {
  return [
    ['Full Name', 'Email', 'Phone', 'Gatekeeper ID', 'Assigned Club', 'Club Code', 'Assigned Champion', 'Account Status', 'Certification Status', 'Certifications'],
    ...rows.map(r => [
      r.full_name,
      r.email,
      r.phone ?? '',
      r.gatekeeper_code ?? '',
      r.club_name ?? '',
      r.club_code ?? '',
      r.champions,
      r.is_active ? 'Active' : 'Inactive',
      PERSON_CERT_STATUS_LABEL[r.cert_status],
      r.certifications,
    ]),
  ]
}
