import Link from 'next/link'
import { ScrollTable } from '@/components/scroll-table'
import { ListCard } from '@/components/hmm/page-header'
import { EmptyState, ErrorState } from '@/components/hmm/list-states'
import { PendingArea, PendingNavProvider } from '@/components/hmm/pending-nav'
import { createClient } from '@/lib/supabase/server'
import { auditPageWindow, formatAuditWhen, parseAuditPage, AUDIT_PATH } from '@/lib/permission-audit'
import { TabToolbar } from '../tab-toolbar'
import { BTN_S, BTN_SM, P, PINNED, TD, TH } from '../perm-ui'
import { AUDIT_ACTION_LABEL, AUDIT_SEARCH_LIMIT, auditActor, auditGroupIds, auditPeopleIds, describeAudit, filterAudit, one, parseQuery, tabHref, type AuditEntry } from '../permissions-view'

// Same filter for the count and the rows, so the pages add up.
const PERMISSION_ACTIONS = 'action.like.permission%,action.like.role_delegation%'
const SELECT = 'id, action, entity_id, details, created_at, actor:profiles!audit_logs_actor_id_fkey(full_name)'

type Raw = { id: string; action: string; entity_id: string | null; details: unknown; created_at: string; actor: { full_name: string } | { full_name: string }[] | null }

export default async function PermissionAuditHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; q?: string | string[] }>
}) {
  const { page: pageParam, q: qParam } = await searchParams
  const q = parseQuery(qParam)
  const supabase = await createClient()

  // Count first so a page past the end can be clamped before fetching rows.
  const { count, error: countError } = await supabase
    .from('audit_logs')
    .select('id', { count: 'exact', head: true })
    .or(PERMISSION_ACTIONS)
  const total = count ?? 0

  // No search: the database pages (50 a time). A search matches the words
  // shown on screen (names, labels), so it reads the newest entries, keeps the
  // matches and pages those.
  let raw: Raw[] = []
  let error = countError
  let win = auditPageWindow(parseAuditPage(pageParam), total)
  if (!q) {
    const res = await supabase.from('audit_logs').select(SELECT).or(PERMISSION_ACTIONS)
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(win.from, win.to)
    raw = (res.data ?? []) as Raw[]
    error = error ?? res.error
  } else {
    const res = await supabase.from('audit_logs').select(SELECT).or(PERMISSION_ACTIONS)
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(0, AUDIT_SEARCH_LIMIT - 1)
    raw = (res.data ?? []) as Raw[]
    error = error ?? res.error
  }

  const details = (r: Raw) => (r.details && typeof r.details === 'object' ? (r.details as Record<string, unknown>) : null)
  const peopleIds = auditPeopleIds(raw.map(r => ({ action: r.action, details: details(r) })))
  const groupIds = auditGroupIds(raw)
  const [{ data: people }, { data: catalog }, { data: groupRows }] = await Promise.all([
    peopleIds.length
      ? supabase.from('profiles').select('id, full_name').in('id', peopleIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    supabase.from('permission_catalog').select('key, label'),
    // HMM-561: name the group on every group entry (archived groups included).
    groupIds.length
      ? supabase.from('permission_groups').select('id, name').in('id', groupIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ])
  const names = new Map((people ?? []).map(p => [p.id, p.full_name]))
  const groups = new Map((groupRows ?? []).map(g => [g.id, g.name]))
  const labels = new Map((catalog ?? []).map(c => [c.key, c.label]))

  let entries: AuditEntry[] = raw.map(e => ({
    id: e.id,
    action: e.action,
    when: formatAuditWhen(e.created_at),
    actor: auditActor(e.action, one(e.actor)?.full_name),
    actionLabel: AUDIT_ACTION_LABEL[e.action] ?? e.action,
    details: describeAudit(e.action, details(e), names, labels, e.action.startsWith('permission_group.') ? (e.entity_id ? groups.get(e.entity_id) ?? null : null) : undefined),
  }))
  let shownTotal = total
  if (q) {
    const matched = filterAudit(entries, q)
    shownTotal = matched.length
    win = auditPageWindow(parseAuditPage(pageParam), shownTotal)
    entries = matched.slice(win.from, win.to + 1)
  }
  const searchCapped = !!q && total > AUDIT_SEARCH_LIMIT
  const pageHref = (page: number) => (q ? tabHref(AUDIT_PATH, { q, page }) : tabHref(AUDIT_PATH, { page }))

  return (
    <PendingNavProvider>
      <ListCard label="Audit history" delay={0}>
        <TabToolbar path={AUDIT_PATH} q={q} searchLabel="Search audit history" placeholder="Search actor, action or details" />
        <p className="m-0 border-b border-hmm-line px-[18px] py-2.5 text-[12.5px] text-hmm-muted max-sm:px-4">
          Every change to role defaults, exceptions, groups and delegations, newest first. Times are Sri Lanka time.
          {searchCapped && ` The search looks through the newest ${AUDIT_SEARCH_LIMIT} changes.`}
        </p>
        <PendingArea>
          {error ? (
            <ErrorState title="We couldn’t load the audit history" text="Please refresh the page to try again." />
          ) : entries.length === 0 ? (
            <EmptyState icon={P.history} title={q ? 'Nothing matches your search' : 'No permission changes yet'} text={q ? 'Try a different name, action or permission.' : undefined} />
          ) : (
            <>
              <ScrollTable label="Permission changes" minWidth={760} className={`${PINNED} overflow-x-auto`}>
                <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
                  <thead>
                    <tr>
                      <th scope="col" className={TH}>When</th>
                      <th scope="col" className={TH}>Actor</th>
                      <th scope="col" className={TH}>Action</th>
                      <th scope="col" className={TH}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map(e => (
                      <tr key={e.id} className="hover:bg-hmm-subtle">
                        <td className={`${TD} whitespace-nowrap tabular-nums text-hmm-ink-2`}>{e.when}</td>
                        <td className={TD}>{e.actor}</td>
                        <th scope="row" className={`${TD} text-left font-semibold`}>{e.actionLabel}</th>
                        <td className={`${TD} text-hmm-ink-2`}>{e.details || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollTable>
              <nav aria-label="Audit history pages" className="flex flex-wrap items-center justify-between gap-3 px-[18px] py-3.5 max-sm:px-4">
                <p className="m-0 text-[12.5px] text-hmm-muted">
                  Showing <b className="font-semibold text-hmm-ink-2">{win.showingFrom} to {win.showingTo}</b> of <b className="font-semibold text-hmm-ink-2">{shownTotal}</b>
                  {q ? ' matches' : ''} · Page {win.page} of {win.totalPages}
                </p>
                <div className="flex items-center gap-2">
                  {win.hasPrevious ? (
                    <Link href={pageHref(win.page - 1)} className={`${BTN_S} ${BTN_SM}`}>Previous<span className="sr-only"> page</span></Link>
                  ) : (
                    <span aria-disabled="true" className={`${BTN_S} ${BTN_SM} cursor-default opacity-50`}>Previous<span className="sr-only"> page</span></span>
                  )}
                  {win.hasNext ? (
                    <Link href={pageHref(win.page + 1)} className={`${BTN_S} ${BTN_SM}`}>Next<span className="sr-only"> page</span></Link>
                  ) : (
                    <span aria-disabled="true" className={`${BTN_S} ${BTN_SM} cursor-default opacity-50`}>Next<span className="sr-only"> page</span></span>
                  )}
                </div>
              </nav>
            </>
          )}
        </PendingArea>
      </ListCard>
    </PendingNavProvider>
  )
}
