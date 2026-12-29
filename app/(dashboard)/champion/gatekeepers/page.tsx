import { loginPath } from '@/lib/login-redirect.server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { myGatekeeperPermissions } from '@/lib/champion/permissions.server'
import { awardableTypes } from '@/lib/certifications.server'
import { todayDateString } from '@/lib/org-date'
import { GatekeepersList } from '@/components/champion-gatekeepers/gatekeepers-list'
import { championGatekeeperParams } from '@/lib/champion/gatekeepers'
import { loadCertSummary, type CertSummary } from '@/lib/cert-summary.server'
import { fetchAllRows, listPageWindow } from '@/lib/fetch-all-rows'
import { matchesCertFilter, personCertStatus } from '@/lib/cert-summary'
import { certCan } from '@/lib/certifications.server'
import { orIlikeContains } from '@/lib/search-filter'
import { CERT_VIEW_PERMISSION } from '@/lib/cert-view'

export const metadata = { title: 'Gatekeepers — HMM Champion' }

const PAGE_SIZE = 10

// Language and why someone was deactivated are shown in the quick view (redesign step 4).
const LIST_COLUMNS = 'id, full_name, email, phone, gatekeeper_code, is_active, preferred_language, deactivation_reason'
type ListRow = {
  id: string; full_name: string; email: string; phone: string | null; gatekeeper_code: string | null; is_active: boolean
  preferred_language: string | null; deactivation_reason: string | null
}

export default async function ChampionGatekeepersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; cert?: string; cstatus?: string; page?: string; gatekeeper?: string }>
}) {
  const raw = await searchParams
  const supabase = await createClient()
  // HMM-634: without "View certification journeys" the database returns no
  // certificates, so the list says so and filtering by them is off.
  const mayViewCerts = await certCan(supabase, CERT_VIEW_PERMISSION)
  const certParams = mayViewCerts ? raw : { ...raw, status: undefined, cert: undefined, cstatus: undefined }
  const params = championGatekeeperParams(certParams)
  const { q, status, cert, cstatus } = certParams
  const requestedPage = params.page
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase.from('profiles').select('club_id, clubs!profiles_club_id_fkey(name)').eq('id', user.id).single()
  if (!profile?.club_id) redirect('/champion')

  const todayStr = todayDateString()

  const clubId = profile.club_id
  const userId = user.id
  // HMM-463: the typed text is plain text, never part of the filter itself.
  const search = orIlikeContains(['full_name', 'email', 'phone', 'gatekeeper_code'], q)
  // The club's Gatekeepers, or the Gatekeepers and the Champion's own row
  // (`both`: the Champion is certified like a Gatekeeper, and the dashboard's
  // certification figures count them).
  // `countOnly`: the database counts the matches and sends no rows.
  function listQuery(who: 'gatekeepers' | 'both', countOnly = false) {
    let query = supabase.from('profiles').select(LIST_COLUMNS, countOnly ? { count: 'exact', head: true } : undefined).eq('club_id', clubId)
    if (who === 'gatekeepers') query = query.eq('role', 'gatekeeper')
    else query = query.or(`role.eq.gatekeeper,id.eq.${userId}`)
    if (search) query = query.or(search)
    return query
  }
  const listRows = (who: 'gatekeepers' | 'both', from: number, to: number) =>
    listQuery(who)
      // Sheet row 16: newest first, id breaks ties so paging is stable.
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)

  const [certTypes, mayRenew, may] = await Promise.all([awardableTypes(supabase), certCan(supabase, 'certifications.award'), myGatekeeperPermissions(supabase)])
  // The club's active Gatekeepers, for adding a certification to several at once
  // (Story 10.5 Sc07), read in batches so nobody past 1,000 is left out (HMM-442).
  const activeGatekeepers = certTypes?.length
    ? await fetchAllRows<{ id: string; full_name: string; gatekeeper_code: string | null }>((from, to) =>
      supabase.from('profiles').select('id, full_name, gatekeeper_code').eq('role', 'gatekeeper').eq('club_id', clubId).eq('is_active', true)
        .order('full_name').order('id').range(from, to))
    : []

  // Their current certificates, shown beside each name there.
  const bulkSummary = mayViewCerts && activeGatekeepers.length ? await loadCertSummary(supabase, activeGatekeepers.map(g => g.id)) : null

  // Status and certification filters are worked out here from the certificates,
  // so they need every matching row (read in batches). Otherwise the database
  // counts the matches and sends just this page's rows (HMM-442).
  // Champion design (redesign step 4): the Champion's own row is not listed,
  // as they are not a Gatekeeper. A list filtered by certification (e.g. opened
  // from a dashboard figure, which counts them) says so when they match.
  let pageRows: (ListRow & { isSelf: boolean })[]
  let summary: CertSummary
  let pageWindow: ReturnType<typeof listPageWindow>
  const selfListed = false
  let ownNote = false
  if (status || cert || cstatus) {
    const [allMatching, fullSummary] = await Promise.all([fetchAllRows<ListRow>((from, to) => listRows('both', from, to)), loadCertSummary(supabase)])
    summary = fullSummary
    const filtered = allMatching
      .map(g => ({ ...g, isSelf: g.id === user.id }))
      // The Champion's own row first.
      .sort((a, b) => Number(b.isSelf) - Number(a.isSelf))
      // One certification status across all of the person's current certificates.
      .filter(g => !status || personCertStatus(g.is_active, summary.byHolder.get(g.id)) === status)
      .filter(g => matchesCertFilter(summary.byHolder.get(g.id) ?? [], cert, cstatus))
    ownNote = !!(cert || cstatus) && filtered.some(g => g.isSelf)
    const gatekeepersOnly = filtered.filter(g => !g.isSelf)
    pageWindow = listPageWindow({ requestedPage, pageSize: PAGE_SIZE, pagedTotal: gatekeepersOnly.length })
    pageRows = pageWindow.rangeFrom === null ? [] : gatekeepersOnly.slice(pageWindow.rangeFrom, pageWindow.rangeTo! + 1)
  } else {
    const { count, error } = await listQuery('gatekeepers', true)
    if (error) throw new Error(`Could not count Gatekeepers: ${error.message}`)
    pageWindow = listPageWindow({ requestedPage, pageSize: PAGE_SIZE, pagedTotal: count ?? 0 })
    let gatekeepers: ListRow[] = []
    if (pageWindow.rangeFrom !== null) {
      const { data, error: rowsError } = await listRows('gatekeepers', pageWindow.rangeFrom, pageWindow.rangeTo!)
      if (rowsError) throw new Error(`Could not read Gatekeepers: ${rowsError.message}`)
      gatekeepers = (data ?? []) as ListRow[]
    }
    pageRows = gatekeepers.map(g => ({ ...g, isSelf: false }))
    summary = mayViewCerts ? await loadCertSummary(supabase, pageRows.map(g => g.id)) : { byHolder: new Map(), types: [] }
  }
  const { page, total, totalPages, showingFrom, showingTo } = pageWindow

  // A shared quick-view link (`gatekeeper=<id>`) for a Gatekeeper not on this
  // page: read just that one, from the Champion's own club.
  const sharedId = raw.gatekeeper
  let shared: ListRow | null = null
  if (sharedId && !pageRows.some(g => g.id === sharedId)) {
    const { data } = await supabase.from('profiles').select(LIST_COLUMNS).eq('club_id', clubId).eq('role', 'gatekeeper').eq('id', sharedId).maybeSingle()
    shared = (data as ListRow | null) ?? null
    if (shared && mayViewCerts && !summary.byHolder.has(shared.id)) {
      const extra = await loadCertSummary(supabase, [shared.id])
      summary.byHolder.set(shared.id, extra.byHolder.get(shared.id) ?? [])
      for (const t of extra.types) if (!summary.types.some(x => x.id === t.id)) summary.types.push(t)
    }
  }
  const withCerts = (g: ListRow) => {
    const certs = summary.byHolder.get(g.id) ?? []
    return { ...g, certs, status: personCertStatus(g.is_active, certs) }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clubName: string = (profile.clubs as any)?.name ?? ''

  return (
    <GatekeepersList
      rows={pageRows.map(g => ({ ...withCerts(g), isSelf: g.isSelf }))}
      shared={shared ? withCerts(shared) : null}
      params={params}
      page={{ page, total, totalPages, showingFrom, showingTo }}
      selfListed={selfListed}
      ownNote={ownNote}
      clubName={clubName}
      summaryTypes={summary.types}
      mayRenew={mayRenew && mayViewCerts}
      mayViewCerts={mayViewCerts}
      may={may}
      bulk={certTypes && certTypes.length > 0
        ? { types: certTypes, people: activeGatekeepers.map(g => ({ id: g.id, name: g.full_name, code: g.gatekeeper_code, clubId: profile.club_id, clubName: null })), certs: bulkSummary?.byHolder ?? new Map(), certTypes: bulkSummary?.types ?? [] }
        : null}
      today={todayStr}
    />
  )
}
