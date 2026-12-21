import type { CSSProperties, ReactNode } from 'react'
import { createClient } from '@/lib/supabase/server'
import { ScrollTable } from '@/components/scroll-table'
import { PendingArea, PendingNavProvider } from '@/components/hmm/pending-nav'
import { AUDIT_ACTION_LABEL, describeAudit } from '@/lib/certification-types'
import { formatOrgDate, formatOrgTime } from '@/lib/org-date'
import { CertificationsHeader, CertKpis, CertTabBar } from '../cert-list-parts'
import { loadCertHeader } from '../cert-header-data'
import { AuditToolbar } from './audit-toolbar'

export const metadata = { title: 'Certifications audit history — HMM Super Admin' }

const PAGE = 300

// Phones/tablets: the table scrolls sideways inside the card with the date
// column pinned (ScrollTable), on the theme's own solid background.
const PINNED_THEME = [
  'relative',
  // HMM-505: scrolls inside its card on laptops too, not the whole page.
  'overflow-x-auto',
  'max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!',
].join(' ')
const th = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const td = 'border-b border-hmm-line px-[18px] py-3 align-middle'
const HISTORY = <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>

// The design's action pill colours: removals red, retirements amber,
// verifications / reactivations / renewals green, everything else navy.
function actionPill(action: string) {
  if (/removed/.test(action)) return 'bg-hmm-err-soft text-hmm-err'
  if (/type_retired/.test(action)) return 'bg-hmm-warn-soft text-hmm-warn'
  if (/verified|reactivated|renewed/.test(action)) return 'bg-hmm-ok-soft text-hmm-ok'
  return 'bg-hmm-navy-soft text-hmm-navy'
}

const Svg = ({ children, className }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)

// Certifications audit history (Story 10.16; portal redesign, Dec 2026) —
// Super Admins only (the route is under /super-admin, and audit_logs can only
// be read by Super Admins). Same query, limit and search as before.
export default async function CertificationAuditPage({ searchParams }: { searchParams: Promise<{ action?: string; q?: string }> }) {
  const { action = '', q = '' } = await searchParams
  const supabase = await createClient()
  let query = supabase
    .from('audit_logs')
    .select('id, action, details, created_at, actor:profiles!audit_logs_actor_id_fkey(full_name)')
    .like('action', 'certification.%')
    .order('created_at', { ascending: false })
    .limit(PAGE)
  const knownAction = action && AUDIT_ACTION_LABEL[action] ? action : ''
  if (knownAction) query = query.eq('action', knownAction)
  const [{ data }, { types, byStatus, holding, waiting }] = await Promise.all([query, loadCertHeader(supabase)])

  const needle = q.trim().toLowerCase()
  const rows = (data ?? []).map(r => {
    const details = (r.details ?? {}) as Record<string, unknown>
    const actor = (Array.isArray(r.actor) ? r.actor[0] : r.actor) as { full_name?: string } | null
    return {
      id: r.id,
      action: r.action,
      when: r.created_at,
      subject: typeof details.subject === 'string' ? details.subject : '—',
      text: describeAudit(r.action, details),
      by: typeof details.actor === 'string' ? details.actor : actor?.full_name ?? 'System',
    }
  }).filter(r => !needle || `${AUDIT_ACTION_LABEL[r.action] ?? ''} ${r.subject} ${r.text} ${r.by}`.toLowerCase().includes(needle))

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      <CertificationsHeader />
      <CertKpis types={byStatus} holding={holding} waiting={waiting} />
      <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '160ms' } as CSSProperties} aria-label="Certification audit history">
        <CertTabBar current="audit" typeCount={types.length} reviews={waiting} />
        <PendingNavProvider>
          <AuditToolbar action={knownAction} q={q} />
          <PendingArea>
            {rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 border-t border-hmm-line px-3 py-10 text-center text-hmm-muted">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Svg className="h-5 w-5">{HISTORY}</Svg></div>
                <b className="text-[14px] text-hmm-ink">{knownAction || needle ? 'No entries match.' : 'No certification activity yet.'}</b>
              </div>
            ) : (
              <ScrollTable label="Certification activity" minWidth={820} className={`${PINNED_THEME} border-t border-hmm-line`}>
                <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
                  <thead>
                    <tr>
                      <th scope="col" className={th}>Date</th>
                      <th scope="col" className={th}>Action</th>
                      <th scope="col" className={th}>Person or type</th>
                      <th scope="col" className={th}>Details</th>
                      <th scope="col" className={th}>By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.id} className="transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0">
                        <td className={`${td} whitespace-nowrap`}>
                          <span className="flex flex-col">
                            <span>{formatOrgDate(r.when, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                            <small className="text-[12px] text-hmm-muted">{formatOrgTime(r.when, { hour: 'numeric', minute: '2-digit' })}</small>
                          </span>
                        </td>
                        <td className={td}>
                          <span className={`inline-flex whitespace-nowrap rounded-full px-[9px] py-[3px] text-[12px] font-semibold ${actionPill(r.action)}`}>
                            {AUDIT_ACTION_LABEL[r.action] ?? r.action}
                          </span>
                        </td>
                        <th scope="row" className={`${td} text-left font-semibold`}>{r.subject}</th>
                        <td className={`${td} max-w-[380px] text-hmm-muted`}>{r.text}</td>
                        <td className={`${td} whitespace-nowrap`}>{r.by}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollTable>
            )}
          </PendingArea>
        </PendingNavProvider>
        <p className="m-0 flex flex-wrap justify-between gap-2 px-5 pb-4 pt-3 text-[12px] text-hmm-muted max-sm:px-4">
          <span>Entries are kept permanently.</span>
          <span>{rows.length} {rows.length === 1 ? 'entry' : 'entries'}{(data ?? []).length === PAGE ? ` (latest ${PAGE})` : ''}</span>
        </p>
      </section>
    </div>
  )
}
