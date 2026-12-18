'use server'

// HMM-164: the Super Admin Clubs, Champions and Gatekeepers downloads. Every
// row that matches the list's search and filters is included, not only the
// page on screen, and each download is recorded in the audit history.
//
// Two locks: the shared guard lets only an active Super Admin in (checked
// before any row is read), and the rows are read with the caller's own client,
// so the database rules (RLS) apply as on the list pages.

import { requireRole, type Caller } from '@/lib/auth/guards.server'
import { writeAuditLog } from '@/lib/audit'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { loadClubFigures } from '@/lib/club-figures'
import { certifiedPct as clubCertifiedPct, filterClubs, parseClubListParams, sortClubs } from '@/lib/club-list'
import { loadClubListRows, loadClubs } from '@/lib/club-list.server'
import { filterChampions, parseChampionListParams } from '@/lib/champion-list'
import { championClubIds, loadChampionListRows, loadChampions } from '@/lib/champion-list.server'
import { parseGatekeeperListParams } from '@/lib/gatekeeper-list'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { personCertStatus } from '@/lib/cert-summary'
import { todayDateString } from '@/lib/org-date'
import {
  applyGatekeeperFilters, championClubId, hasGatekeeperCertFilters, matchesGatekeeperCertFilters, type GatekeeperListFilters,
} from '@/lib/super-admin-lists.server'
import {
  championsCsvRows, certificationsCell, cleanExportFilters, clubsCsvRows, exportFileName, gatekeepersCsvRows, isExportList,
  type CsvRows, type ExportList,
} from '@/lib/list-export'

export type ExportListResult =
  | { ok: true; fileName: string; rows: CsvRows; rowCount: number }
  | { ok: false; error: string }

const EXPORT_FAILED = 'The download could not be prepared. Please try again.'

type Supabase = Caller['supabase']

// Clubs and Champions (portal redesign, Dec 2026): the redesigned lists load
// every club / Champion and filter and sort them in memory (lib/club-list.ts,
// lib/champion-list.ts). The export loads them the same way and applies the
// very same rules, so the file holds exactly the list on screen, every page.

async function clubsExport(supabase: Supabase, f: Record<string, string>): Promise<CsvRows> {
  const params = parseClubListParams(f)
  const clubs = await loadClubs(supabase)
  const all = await loadClubListRows(supabase, clubs, await loadClubFigures(supabase, clubs.map(c => c.id)))
  return clubsCsvRows(sortClubs(filterClubs(all, params), params.sort).map(r => ({
    name: r.name,
    club_code: r.club_code,
    location: r.location,
    district: r.district,
    is_active: r.is_active,
    gatekeepers: r.gatekeepers,
    champions: r.champions.join('; '),
    certified_pct: clubCertifiedPct(r),
  })))
}

async function championsExport(supabase: Supabase, f: Record<string, string>): Promise<CsvRows> {
  const params = parseChampionListParams(f)
  const base = await loadChampions(supabase)
  const { rows } = await loadChampionListRows(supabase, base, await loadClubFigures(supabase, championClubIds(base)))
  return championsCsvRows(filterChampions(rows, params).map(r => ({
    full_name: r.full_name,
    email: r.email,
    phone: r.phone,
    title: r.title,
    club_name: r.club?.name ?? '—',
    gatekeepers: r.gatekeepers,
    is_active: r.is_active,
  })))
}

// Gatekeepers: the list asks the database for one page at a time (HMM-442),
// so the export runs the same filters in the database and reads every row in
// batches, newest first with id breaking ties (sheet row 16).
/** Active Champions' names by club, "A; B" when a club has more than one. */
async function championNamesByClub(supabase: Supabase): Promise<Map<string, string>> {
  const rows = await fetchAllRows<{ id: string; full_name: string; club_id: string | null }>((from, to) =>
    supabase.from('profiles').select('id, full_name, club_id').eq('role', 'champion').eq('is_active', true)
      .order('full_name').order('id').range(from, to))
  const byClub = new Map<string, string[]>()
  for (const r of rows) if (r.club_id) byClub.set(r.club_id, [...(byClub.get(r.club_id) ?? []), r.full_name])
  return new Map([...byClub].map(([club, names]) => [club, names.join('; ')]))
}

async function gatekeepersExport(supabase: Supabase, raw: Record<string, string>): Promise<CsvRows> {
  // Read the filters exactly as the page does (an unknown status is ignored).
  const p = parseGatekeeperListParams(raw)
  const f: GatekeeperListFilters = { q: p.q, club: p.club, status: p.status, champion: p.champion, cert: p.cert, cstatus: p.cstatus }
  type Row = { id: string; full_name: string; email: string; phone: string | null; gatekeeper_code: string | null; is_active: boolean; club_id: string | null }
  // The Champion filter uses the same active-Champion list as the page.
  const { data: activeChampions, error: champError } = f.champion
    ? await supabase.from('profiles').select('id, club_id').eq('role', 'champion').eq('is_active', true).eq('id', f.champion)
    : { data: [], error: null }
  if (champError) throw new Error(`Could not read Champions: ${champError.message}`)
  const champClubId = championClubId(activeChampions ?? [], f.champion)

  const [matching, summary, clubs, champions] = await Promise.all([
    fetchAllRows<Row>((from, to) =>
      applyGatekeeperFilters(supabase.from('profiles').select('id, full_name, email, phone, gatekeeper_code, is_active, club_id'), f, champClubId)
        .order('created_at', { ascending: false }).order('id').range(from, to)),
    // Every current certificate: needed for the status and certification
    // filters, and for each row's Certifications column.
    loadCertSummary(supabase),
    fetchAllRows<{ id: string; name: string; club_code: string | null }>((from, to) =>
      supabase.from('clubs').select('id, name, club_code').order('id').range(from, to)),
    championNamesByClub(supabase),
  ])
  const rows = hasGatekeeperCertFilters(f) ? matching.filter(g => matchesGatekeeperCertFilters(g, summary, f)) : matching
  const clubById = new Map(clubs.map(c => [c.id, c]))
  const typeNames = new Map(summary.types.map(t => [t.id, t.name]))
  const today = todayDateString()

  return gatekeepersCsvRows(rows.map(g => {
    const certs = summary.byHolder.get(g.id) ?? []
    const club = g.club_id ? clubById.get(g.club_id) : undefined
    return {
      full_name: g.full_name,
      email: g.email,
      phone: g.phone,
      gatekeeper_code: g.gatekeeper_code,
      club_name: club?.name ?? null,
      club_code: club?.club_code ?? null,
      champions: g.club_id ? (champions.get(g.club_id) ?? '') : '',
      is_active: g.is_active,
      cert_status: personCertStatus(g.is_active, certs),
      certifications: certificationsCell(certs, typeNames, today),
    }
  }))
}

/** Every row of `list` matching `filters` (the list page's own search and filters), as CSV rows with a header. */
export async function exportListCsvAction(list: ExportList, filters: unknown): Promise<ExportListResult> {
  if (!isExportList(list)) return { ok: false, error: EXPORT_FAILED }
  const guard = await requireRole(['super_admin'], 'Only Super Admins can download these lists.')
  if (!guard.ok) return { ok: false, error: guard.message }
  const { caller } = guard

  const f = cleanExportFilters(list, filters)
  let rows: CsvRows
  try {
    rows = list === 'clubs' ? await clubsExport(caller.supabase, f)
      : list === 'champions' ? await championsExport(caller.supabase, f)
      : await gatekeepersExport(caller.supabase, f)
  } catch (err) {
    console.error(`[exportListCsvAction] ${list}:`, err instanceof Error ? err.message : err)
    return { ok: false, error: EXPORT_FAILED }
  }

  const rowCount = rows.length - 1 // minus the header
  // Story HMM-164 Sc03: who downloaded which list, with which filters, and how
  // many rows. The rows themselves are never copied into the audit history.
  await writeAuditLog({
    actorId: caller.id,
    action: `${list}.exported`,
    entityType: list === 'clubs' ? 'club' : list === 'champions' ? 'champion' : 'gatekeeper',
    details: { list, filters: f, row_count: rowCount, format: 'csv' },
  })

  return { ok: true, fileName: exportFileName(list, todayDateString()), rows, rowCount }
}
