import Link from 'next/link'
import type { ReactNode } from 'react'
import { ScrollTable } from '@/components/scroll-table'
import { PendingArea, PendingLink, PendingNavProvider } from '@/components/hmm/pending-nav'
import { CertChips } from '@/components/certifications/cert-chips'
import { Badge } from '@/components/certifications/cert-ui'
import type { BulkPerson } from '@/components/certifications/bulk-award-button'
import type { AwardableType } from '@/lib/certifications.server'
import { pageNumbers } from '@/lib/club-list'
import { gatekeeperFilterChips, gatekeeperListHref, hasGatekeeperFilters, type GatekeeperListParams, type GatekeeperListRow } from '@/lib/gatekeeper-list'
import { PERSON_CERT_STATUS_LABEL } from './gatekeeper-status'
import { ExportListButton } from '@/components/export-list-button'
import { BulkAwardSheetButton } from './bulk-award-sheet'
import { GatekeeperToolbar } from './gatekeeper-toolbar'
import { GatekeeperQuickViewLink, GatekeeperQuickViewProvider, GatekeeperQuickViewRow } from './gatekeeper-quick-view'
import { STATUS_TONE } from './status-tone'

// Gatekeepers list view (portal redesign, Dec 2026). page.tsx reads one page
// of Gatekeepers from the database (HMM-442) and passes it here with the
// figures each row needs; this only lays them out. A row, name or eye button
// opens the quick-view panel (gatekeeper-quick-view.tsx).

const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
const EYE = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
const PEN = <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>
const PLUS = <path d="M12 5v14M5 12h14" />
const PEOPLE = <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>
const PERSON = <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>

const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

// Phones/tablets: the table scrolls sideways inside the card with the
// gatekeeper column pinned (ScrollTable), on the theme's own solid background.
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
const iconBtn = 'grid h-8 w-8 place-items-center rounded-lg text-hmm-muted transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus'
const secondaryBtn = 'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-4 text-[13.5px] font-semibold text-hmm-ink transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'

export function GatekeepersList({
  rows, shared, params, page, clubs, champions, types, activeClubCount, mayRenew, bulk, today,
}: {
  rows: GatekeeperListRow[]
  /** `gatekeeper=<id>` from a shared link, when that Gatekeeper isn't on this page. */
  shared: GatekeeperListRow | null
  params: GatekeeperListParams
  page: { page: number; total: number; totalPages: number; showingFrom: number; showingTo: number }
  /** Active clubs, for the club filter. */
  clubs: { id: string; name: string }[]
  /** Active Champions, for the Champion filter. */
  champions: { id: string; full_name: string }[]
  types: { id: string; name: string; code: string; status: string }[]
  activeClubCount: number
  mayRenew: boolean
  /** "Add to several people", when there is a certification to add. */
  bulk: { people: BulkPerson[]; types: AwardableType[] } | null
  today: string
}) {
  const chips = gatekeeperFilterChips(params, clubs, champions, types)
  const filtered = hasGatekeeperFilters(params)
  const clearHref = gatekeeperListHref(params, { q: '', status: '', club: '', champion: '', cert: '', cstatus: '' })
  const typeMap = new Map(types.map(t => [t.id, t]))

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0">
          <p className="text-[12.5px] text-hmm-muted">People &amp; clubs</p>
          <h1 className="mt-1 font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink sm:text-[30px]">Gatekeepers</h1>
          <p className="mt-1 max-w-[64ch] text-[13.5px] text-hmm-ink-2">Gatekeepers and their certifications across {activeClubCount} active clubs.</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full max-sm:[&>*]:flex-1">
          {/* Every Gatekeeper matching the search and filters, not only this page (HMM-164). */}
          <ExportListButton
            list="gatekeepers"
            filters={{ q: params.q, status: params.status, club: params.club, champion: params.champion, cert: params.cert, cstatus: params.cstatus }}
            total={page.total}
          />
          {bulk && (
            <BulkAwardSheetButton
              types={bulk.types}
              today={today}
              clubs={clubs}
              people={bulk.people}
              className={secondaryBtn}
              label={<><Icon className="h-[17px] w-[17px]">{PEOPLE}</Icon>Add to several people</>}
            />
          )}
          <Link
            href="/super-admin/gatekeepers/new"
            className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-hmm-amber px-4 text-[13.5px] font-semibold text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] transition-colors hover:bg-hmm-amber-hover focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
          >
            <Icon className="h-[17px] w-[17px]">{PLUS}</Icon>
            Add Gatekeeper
          </Link>
        </div>
      </section>

      <PendingNavProvider>
      <GatekeeperQuickViewProvider gatekeepers={shared ? [...rows, shared] : rows} types={types} today={today}>
      <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '80ms' } as React.CSSProperties} aria-label="Gatekeeper list">
        <GatekeeperToolbar params={params} clubs={clubs} champions={champions} types={types} />
        <PendingArea label="Updating the gatekeeper list…">

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-[18px] pt-3 max-sm:px-4">
            {chips.map(c => (
              <PendingLink
                key={c.key}
                href={c.href}
                aria-label={`Remove filter ${c.label}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-hmm-amber-tint px-2.5 py-1 text-[12.5px] font-semibold text-hmm-amber-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus"
              >
                {c.label}<span aria-hidden="true" className="text-[14px] leading-none">×</span>
              </PendingLink>
            ))}
            <PendingLink href={clearHref} className="rounded text-[12.5px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus">
              Clear all
            </PendingLink>
          </div>
        )}

        {page.total === 0 ? (
          <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-muted">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{PERSON}</Icon></div>
            {!filtered ? (
              <b className="text-[14px] text-hmm-ink">No gatekeepers yet.</b>
            ) : (
              <>
                <b className="text-[14px] text-hmm-ink">No gatekeepers match your filters.</b>
                <p className="max-w-[30ch] text-[12.5px]">Try a different name or clear the filters.</p>
                <PendingLink href={clearHref} className={`mt-1 ${secondaryBtn}`}>Clear filters</PendingLink>
              </>
            )}
          </div>
        ) : (
          <>
            <ScrollTable label="Gatekeepers" minWidth={900} className={PINNED_THEME}>
              <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
                <thead>
                  <tr>
                    <th scope="col" className={th}>Gatekeeper</th>
                    <th scope="col" className={th}>Club &amp; champion</th>
                    <th scope="col" className={th}>Certifications</th>
                    <th scope="col" className={th}>Status</th>
                    <th scope="col" className={`${th} text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(g => {
                    const href = `/super-admin/gatekeepers/${g.id}`
                    return (
                      <GatekeeperQuickViewRow key={g.id} gatekeeperId={g.id} className="cursor-pointer transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0">
                        <th scope="row" className={`${td} text-left font-normal`}>
                          <span className="flex min-w-[220px] max-w-[300px] items-center gap-3">
                            <span aria-hidden="true" className={`grid h-9 w-9 flex-none place-items-center rounded-full text-[12.5px] font-bold ${g.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-subtle text-hmm-muted'}`}>
                              {initials(g.full_name)}
                            </span>
                            <span className="flex min-w-0 flex-col">
                              <GatekeeperQuickViewLink gatekeeperId={g.id} title={g.full_name} className={`truncate rounded font-semibold hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus ${g.is_active ? 'text-hmm-ink' : 'text-hmm-ink-2'}`}>
                                {g.full_name}
                              </GatekeeperQuickViewLink>
                              {g.gatekeeper_code && <small className="font-mono text-[12px] text-hmm-muted">{g.gatekeeper_code}</small>}
                            </span>
                          </span>
                        </th>
                        <td className={td}>
                          {g.club ? (
                            <span className="flex min-w-[160px] max-w-[240px] flex-col">
                              <b className="truncate font-medium text-hmm-ink" title={g.club.name}>{g.club.name}</b>
                              <small className="truncate text-[12px] text-hmm-muted">
                                {g.championName ?? <span className="font-semibold text-hmm-warn">No active champion</span>}
                                {!g.club.is_active && <> · <span className="font-semibold text-hmm-warn">Club paused</span></>}
                              </small>
                            </span>
                          ) : (
                            <span className="text-[12.5px] text-hmm-muted">No club assigned</span>
                          )}
                        </td>
                        <td className={td}>
                          <CertChips certs={g.certs} types={typeMap} today={today} renewBase={mayRenew ? href : null} theme="hmm" />
                        </td>
                        <td className={td}>
                          <Badge tone={STATUS_TONE[g.status]} theme="hmm">{PERSON_CERT_STATUS_LABEL[g.status]}</Badge>
                        </td>
                        <td className={`${td} text-right`}>
                          <span className="inline-flex items-center justify-end gap-1">
                            <GatekeeperQuickViewLink gatekeeperId={g.id} label={`View ${g.full_name}`} className={iconBtn}><Icon>{EYE}</Icon></GatekeeperQuickViewLink>
                            {/* Same two actions on every row, active or not (design, as on Champions). Reactivating is on the gatekeeper page, which asks first. */}
                            <Link href={`${href}/edit`} aria-label={`Edit ${g.full_name}`} className={iconBtn}><Icon>{PEN}</Icon></Link>
                          </span>
                        </td>
                      </GatekeeperQuickViewRow>
                    )
                  })}
                </tbody>
              </table>
            </ScrollTable>

            <nav aria-label="Gatekeeper pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-hmm-line px-[18px] py-3.5 text-[13px] text-hmm-ink-2 max-sm:px-4">
              <span>Showing <b className="font-semibold text-hmm-ink">{page.showingFrom}–{page.showingTo}</b> of <b className="font-semibold text-hmm-ink">{page.total}</b> gatekeepers</span>
              {page.totalPages > 1 && (
                <span className="flex items-center gap-1">
                  <PageLink href={page.page > 1 ? gatekeeperListHref(params, { page: page.page - 1 }) : null} label="Previous page">‹</PageLink>
                  {pageNumbers(page.page, page.totalPages).map((n, i) =>
                    n === 'gap' ? (
                      <span key={`gap${i}`} aria-hidden="true" className="px-1 text-hmm-muted">…</span>
                    ) : (
                      <PageLink key={n} href={gatekeeperListHref(params, { page: n })} current={n === page.page} label={`Page ${n}`}>{n}</PageLink>
                    ),
                  )}
                  <PageLink href={page.page < page.totalPages ? gatekeeperListHref(params, { page: page.page + 1 }) : null} label="Next page">›</PageLink>
                </span>
              )}
            </nav>
          </>
        )}
        </PendingArea>
      </section>
      </GatekeeperQuickViewProvider>
      </PendingNavProvider>
    </div>
  )
}

function PageLink({ href, current = false, label, children }: { href: string | null; current?: boolean; label: string; children: ReactNode }) {
  const cls = 'grid h-8 min-w-8 place-items-center rounded-lg px-1 text-[13px] tabular-nums'
  if (!href) return <span aria-hidden="true" className={`${cls} text-hmm-ink-2 opacity-35`}>{children}</span>
  if (current) return <span aria-current="page" aria-label={label} className={`${cls} bg-hmm-amber font-bold text-hmm-on-amber`}>{children}</span>
  return (
    <PendingLink href={href} aria-label={label} className={`${cls} font-medium text-hmm-ink-2 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus`}>
      {children}
    </PendingLink>
  )
}
