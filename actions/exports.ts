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
import { fetchAllRows, inBatches } from '@/lib/fetch-all-rows'
import { loadClubFigures, certifiedPct, type ClubFigures } from '@/lib/club-figures'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { personCertStatus } from '@/lib/cert-summary'
import { todayDateString } from '@/lib/org-date'
import {
  applyChampionFilters, applyClubFilters, applyGatekeeperFilters, championCertFilter, championClubId,
  hasGatekeeperCertFilters, matchesGatekeeperCertFilters,
  type ChampionListFilters, type ClubListFilters, type GatekeeperListFilters,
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
// Rows are read newest first with id breaking ties, as on the list pages (sheet
// row 16); the id also keeps batches from skipping or repeating a row.

async function figuresFor(supabase: Supabase, clubIds: string[]): Promise<Map<string, ClubFigures>> {
  const maps = await Promise.all(inBatches(clubIds).map(ids => loadClubFigures(supabase, ids)))
  return new Map(maps.flatMap(m => [...m]))
}

/** Active Champions' names by club, "A; B" when a club has more than one. */
async function championNamesByClub(supabase: Supabase, clubIds?: string[]): Promise<Map<string, string>> {
  const read = (ids?: string[]) => fetchAllRows<{ id: string; full_name: string; club_id: string | null }>((from, to) => {
    let q = supabase.from('profiles').select('id, full_name, club_id').eq('role', 'champion').eq('is_active', true)
    if (ids) q = q.in('club_id', ids)
    return q.order('full_name').order('id').range(from, to)
  })
  const rows = clubIds ? (await Promise.all(inBatches(clubIds).map(read))).flat() : await read()
  const byClub = new Map<string, string[]>()
  for (const r of rows) if (r.club_id) byClub.set(r.club_id, [...(byClub.get(r.club_id) ?? []), r.full_name])
  return new Map([...byClub].map(([club, names]) => [club, names.join('; ')]))
}

async function clubsExport(supabase: Supabase, f: ClubListFilters): Promise<CsvRows> {
  type Row = { id: string; club_code: string | null; name: string; location: string; is_active: boolean }
  const clubs = await fetchAllRows<Row>((from, to) =>
    applyClubFilters(supabase.from('clubs').select('id, club_code, name, location, is_active'), f).order('created_at', { ascending: false }).order('id').range(from, to))
  const ids = clubs.map(c => c.id)
  const [champions, figures] = await Promise.all([championNamesByClub(supabase, ids), figuresFor(supabase, ids)])
  return clubsCsvRows(clubs.map(c => ({
    name: c.name,
    club_code: c.club_code,
    location: c.location,
    is_active: c.is_active,
    gatekeepers: figures.get(c.id)?.gatekeepers ?? 0,
    champions: champions.get(c.id) ?? '',
    certified_pct: certifiedPct(figures.get(c.id)),
  })))
}

async function championsExport(supabase: Supabase, f: ChampionListFilters): Promise<CsvRows> {
  type Row = { id: string; full_name: string; email: string; phone: string | null; title: string | null; is_active: boolean; club_id: string | null; // A many-to-one join comes back as one object; Supabase's types without a
    // generated schema call it a list, so both are handled.
    clubs: { name: string } | { name: string }[] | null }
  const { ids: certIds } = await championCertFilter(supabase, f)
  const champions = await fetchAllRows<Row>((from, to) =>
    applyChampionFilters(supabase.from('profiles').select('id, full_name, email, phone, title, is_active, club_id, clubs!profiles_club_id_fkey(name)'), f, certIds)
      .order('created_at', { ascending: false }).order('id').range(from, to))
  const clubIds = [...new Set(champions.map(c => c.club_id).filter((id): id is string => !!id))]
  const figures = await figuresFor(supabase, clubIds)
  return championsCsvRows(champions.map(c => ({
    full_name: c.full_name,
    email: c.email,
    phone: c.phone,
    title: c.title,
    club_name: (Array.isArray(c.clubs) ? c.clubs[0]?.name : c.clubs?.name) ?? '—',
    gatekeepers: c.club_id ? (figures.get(c.club_id)?.gatekeepers ?? 0) : 0,
    is_active: c.is_active,
  })))
}

async function gatekeepersExport(supabase: Supabase, f: GatekeeperListFilters): Promise<CsvRows> {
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
