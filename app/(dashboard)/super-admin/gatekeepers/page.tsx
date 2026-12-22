import { createClient } from '@/lib/supabase/server'
import { awardableTypes } from '@/lib/certifications.server'
import { todayDateString } from '@/lib/org-date'
import { loadCertSummary, type CertSummary } from '@/lib/cert-summary.server'
import { parseGatekeeperListParams, type GatekeeperListRow } from '@/lib/gatekeeper-list'
import { GatekeepersList } from './gatekeepers-list'
import { fetchAllRows, listPageWindow } from '@/lib/fetch-all-rows'
import { matchesCertFilter, personCertStatus } from '@/lib/cert-summary'
import { certCan } from '@/lib/certifications.server'
import { orIlikeContains } from '@/lib/search-filter'

export const metadata = { title: 'Gatekeepers — HMM Super Admin' }

const PAGE_SIZE = 10

const LIST_COLUMNS = 'id, full_name, email, phone, gatekeeper_code, preferred_language, is_active, deactivation_reason, club_id'
type ListRow = {
  id: string; full_name: string; email: string; phone: string | null; gatekeeper_code: string | null
  preferred_language: string | null; is_active: boolean; deactivation_reason: string | null; club_id: string | null
}

export default async function GatekeepersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; club?: string; status?: string; champion?: string; cert?: string; cstatus?: string; page?: string; gatekeeper?: string }>
}) {
  const raw = await searchParams
  const params = parseGatekeeperListParams(raw)
  // Quick-view link (`gatekeeper=<id>`); only a well-formed id is looked up.
  const sharedId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw.gatekeeper ?? '') ? raw.gatekeeper! : null
  const { q, club: clubFilter, status, champion: championFilter, cert, cstatus, page: requestedPage } = params
  const supabase = await createClient()
  const todayStr = todayDateString()

  const [{ data: clubs }, { data: champions }, certTypes, activeGatekeepers, mayRenew] = await Promise.all([
    supabase.from('clubs').select('id, name, club_code, is_active').order('name'),
    supabase.from('profiles').select('id, full_name, club_id').eq('role', 'champion').eq('is_active', true).order('full_name'),
    awardableTypes(supabase),
    // Everyone a certification can be added to in one go (Story 10.5 Sc07),
    // read in batches so nobody past 1,000 is left out (HMM-442).
    fetchAllRows<{ id: string; full_name: string; gatekeeper_code: string | null; club_id: string | null }>((from, to) =>
      supabase.from('profiles').select('id, full_name, gatekeeper_code, club_id').eq('role', 'gatekeeper').eq('is_active', true)
        .order('full_name').order('id').range(from, to)),
    certCan(supabase, 'certifications.award'),
  ])

  const clubList = clubs ?? []
  const clubById = Object.fromEntries(clubList.map(c => [c.id, c]))
  const championByClub = Object.fromEntries((champions ?? []).map(c => [c.club_id, c]))
  const activeClubCount = clubList.filter(c => c.is_active).length

  // The search, club and Champion filters, on any profiles query.
  // HMM-463: the typed text is plain text, never part of the filter itself.
  const search = orIlikeContains(['full_name', 'email', 'phone', 'gatekeeper_code'], q)
  const championClubId = championFilter
    ? ((champions ?? []).find(c => c.id === championFilter)?.club_id ?? '00000000-0000-0000-0000-000000000000')
    : null
  // `countOnly`: the database counts the matches and sends no rows.
  function listQuery(countOnly = false) {
    let query = supabase.from('profiles').select(LIST_COLUMNS, countOnly ? { count: 'exact', head: true } : undefined).eq('role', 'gatekeeper')
    if (search) query = query.or(search)
    if (clubFilter) query = query.eq('club_id', clubFilter)
    if (championClubId) query = query.eq('club_id', championClubId)
    return query
  }
  const listRows = (from: number, to: number) =>
    listQuery()
      // Sheet row 16: newest first, id breaks ties so paging is stable.
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)

  // Status and certification filters are worked out here from the certificates,
  // so they need every matching row (read in batches). Otherwise the database
  // counts the matches and sends just this page's rows (HMM-442).
  let pageRows: ListRow[]
  let summary: CertSummary
  let pageWindow: ReturnType<typeof listPageWindow>
  if (status || cert || cstatus) {
    const [allMatching, fullSummary] = await Promise.all([fetchAllRows<ListRow>(listRows), loadCertSummary(supabase)])
    summary = fullSummary
    const filtered = allMatching
      // Status = one certification status across all of the person's current certificates.
      .filter(g => !status || personCertStatus(g.is_active, summary.byHolder.get(g.id)) === status)
      .filter(g => matchesCertFilter(summary.byHolder.get(g.id) ?? [], cert, cstatus))
    pageWindow = listPageWindow({ requestedPage, pageSize: PAGE_SIZE, pagedTotal: filtered.length })
    pageRows = pageWindow.rangeFrom === null ? [] : filtered.slice(pageWindow.rangeFrom, pageWindow.rangeTo! + 1)
  } else {
    const { count, error } = await listQuery(true)
    if (error) throw new Error(`Could not count Gatekeepers: ${error.message}`)
    pageWindow = listPageWindow({ requestedPage, pageSize: PAGE_SIZE, pagedTotal: count ?? 0 })
    if (pageWindow.rangeFrom === null) {
      pageRows = []
    } else {
      const { data, error: rowsError } = await listRows(pageWindow.rangeFrom, pageWindow.rangeTo!)
      if (rowsError) throw new Error(`Could not read Gatekeepers: ${rowsError.message}`)
      pageRows = (data ?? []) as ListRow[]
    }
    summary = await loadCertSummary(supabase, [...pageRows.map(g => g.id), ...(sharedId ? [sharedId] : [])])
  }
  const { page, total, totalPages, showingFrom, showingTo } = pageWindow

  // A shared quick-view link (`gatekeeper=<id>`) for someone not on this page:
  // read just that Gatekeeper so the panel can open on them.
  let sharedRow: ListRow | null = null
  if (sharedId && !pageRows.some(g => g.id === sharedId)) {
    const { data } = await supabase.from('profiles').select(LIST_COLUMNS).eq('role', 'gatekeeper').eq('id', sharedId).maybeSingle()
    sharedRow = (data as ListRow | null) ?? null
  }

  const toRow = (g: ListRow): GatekeeperListRow => {
    const club = g.club_id ? clubById[g.club_id] : null
    const certs = summary.byHolder.get(g.id) ?? []
    return {
      id: g.id,
      full_name: g.full_name,
      email: g.email,
      phone: g.phone,
      gatekeeper_code: g.gatekeeper_code,
      preferred_language: g.preferred_language,
      is_active: g.is_active,
      deactivation_reason: g.deactivation_reason,
      status: personCertStatus(g.is_active, certs),
      certs,
      club: club ? { name: club.name, code: club.club_code, is_active: club.is_active } : null,
      championName: g.club_id ? championByClub[g.club_id]?.full_name ?? null : null,
    }
  }
  const rows = pageRows.map(toRow)

  return (
    <GatekeepersList
      rows={rows}
      shared={sharedRow ? toRow(sharedRow) : null}
      params={params}
      page={{ page, total, totalPages, showingFrom, showingTo }}
      clubs={clubList.filter(c => c.is_active).map(c => ({ id: c.id, name: c.name }))}
      champions={(champions ?? []).map(c => ({ id: c.id, full_name: c.full_name }))}
      types={summary.types}
      activeClubCount={activeClubCount}
      mayRenew={!!mayRenew}
      bulk={certTypes && certTypes.length > 0 ? {
        types: certTypes,
        people: activeGatekeepers.map(g => ({ id: g.id, name: g.full_name, code: g.gatekeeper_code, clubId: g.club_id, clubName: clubById[g.club_id ?? '']?.name ?? null })),
      } : null}
      today={todayStr}
    />
  )
}
