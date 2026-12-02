import Link from 'next/link'
import type { ReactNode } from 'react'
import { reactivateClubFormAction } from '@/actions/clubs'
import {
  certifiedPct, clubListHref, districtOptions, filterChips, filterClubs, pageClubs, pageNumbers,
  sortClubs, type ClubListParams, type ClubListRow,
} from '@/lib/club-list'
import { ScrollTable } from '@/components/scroll-table'
import { PendingArea, PendingLink, PendingNavProvider } from '@/components/hmm/pending-nav'
import { ClubToolbar } from './club-toolbar'
import { ClubQuickViewProvider, QuickViewLink, QuickViewRow, StatusPill } from './club-quick-view'
import { ExportClubsButton, type ExportRow } from './export-clubs-button'

// Clubs list view (portal redesign, Dec 2026). page.tsx loads every club with
// its figures (lib/club-list.server.ts); this filters, sorts and pages them in
// memory (lib/club-list.ts): sorting by gatekeepers or certified % needs every
// club's numbers. Fine at today's few dozen clubs.

const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
const EYE = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
const PEN = <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>
const PLUS = <path d="M12 5v14M5 12h14" />
const REACTIVATE = <><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>
const SEARCH = <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>

const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

// Phones/tablets: the table scrolls sideways inside the card with the club
// column pinned (ScrollTable). The pinned cells need the theme's own solid
// background instead of ScrollTable's white. `relative` keeps the table's
// visually-hidden labels inside the scroll box (else they widen the page).
const PINNED_THEME = [
  'relative',
  'max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!',
].join(' ')

const th = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const td = 'border-b border-hmm-line px-[18px] py-3 align-middle'
const iconBtn = 'grid h-8 w-8 place-items-center rounded-lg text-hmm-muted transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus'

export function ClubsList({ all, params, openClubId }: { all: ClubListRow[]; params: ClubListParams; openClubId?: string }) {
  const view = pageClubs(sortClubs(filterClubs(all, params), params.sort), params.page)
  // The quick-view panel can open on any club shown, or on a shared link's club.
  const shared = openClubId ? all.find(c => c.id === openClubId) : undefined
  const quickClubs = shared && !view.rows.includes(shared) ? [...view.rows, shared] : view.rows
  const chips = filterChips(params)
  const clearHref = clubListHref(params, { q: '', status: 'all', district: '' })

  // Export covers the rows shown on this page, with the same figures as the table.
  const exportRows: ExportRow[] = view.rows.map(r => ({
    name: r.name,
    club_code: r.club_code,
    location: r.location,
    district: r.district,
    is_active: r.is_active,
    gatekeepers: r.gatekeepers,
    champions: r.champions.join('; '),
    certified_pct: certifiedPct(r),
  }))

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0">
          <p className="text-[12.5px] text-hmm-muted">People &amp; clubs</p>
          <h1 className="mt-1 font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink sm:text-[30px]">Clubs</h1>
          <p className="mt-1 max-w-[64ch] text-[13.5px] text-hmm-ink-2">Every Rotary club in the network, its champions and how its gatekeepers are doing.</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full max-sm:[&>*]:flex-1">
          <ExportClubsButton rows={exportRows} />
          <Link
            href="/super-admin/clubs/new"
            className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-hmm-amber px-4 text-[13.5px] font-semibold text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] transition-colors hover:bg-hmm-amber-hover focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
          >
            <Icon className="h-[17px] w-[17px]">{PLUS}</Icon>
            Create club
          </Link>
        </div>
      </section>

      <PendingNavProvider>
      <ClubQuickViewProvider clubs={quickClubs}>
      <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '80ms' } as React.CSSProperties} aria-label="Club list">
        <ClubToolbar params={params} districts={districtOptions(all)} clubCount={all.length} />
        <PendingArea label="Updating the club list…">

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-[18px] pt-3 max-sm:px-4">
            {chips.map(c => (
              <PendingLink
                key={c.key}
                href={c.href}
                aria-label={`Remove filter ${c.label}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-hmm-amber-tint px-2.5 py-1 text-[12.5px] font-semibold text-hmm-amber-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus"
              >
                {c.label}<span aria-hidden="true" className="text-[14px] leading-none">×</span>
              </PendingLink>
            ))}
            <PendingLink href={clearHref} className="rounded text-[12.5px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus">
              Clear all
            </PendingLink>
          </div>
        )}

        {view.total === 0 ? (
          <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-muted">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{SEARCH}</Icon></div>
            {all.length === 0 ? (
              <b className="text-[14px] text-hmm-ink">No clubs yet. Create one to get started.</b>
            ) : (
              <>
                <b className="text-[14px] text-hmm-ink">No clubs match your filters</b>
                <p className="max-w-[30ch] text-[12.5px]">Try a different name or clear the filters.</p>
                <PendingLink
                  href={clearHref}
                  className="mt-1 inline-flex h-10 items-center rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-4 text-[13.5px] font-semibold text-hmm-ink hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
                >
                  Clear filters
                </PendingLink>
              </>
            )}
          </div>
        ) : (
          <>
            {params.view === 'cards' ? <ClubCards rows={view.rows} /> : (
            <ScrollTable label="Clubs" minWidth={820} className={PINNED_THEME}>
              <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
                <thead>
                  <tr>
                    <th scope="col" className={th}>Club</th>
                    <th scope="col" className={th}>Champions</th>
                    <th scope="col" className={`${th} text-right`}>Gatekeepers</th>
                    <th scope="col" className={th}>Certified</th>
                    <th scope="col" className={th}>Status</th>
                    <th scope="col" className={`${th} text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map(club => {
                    const pct = certifiedPct(club)
                    const good = pct !== null && pct >= 80
                    return (
                      <QuickViewRow
                        key={club.id}
                        clubId={club.id}
                        className="cursor-pointer transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0"
                      >
                        <th scope="row" className={`${td} text-left font-normal`}>
                          <span className="flex min-w-[220px] max-w-[280px] items-center gap-3" title={club.name}>
                            <span aria-hidden="true" className={`grid h-9 w-9 flex-none place-items-center rounded-[10px] text-[12.5px] font-bold ${club.is_active ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-muted'}`}>
                              {initials(club.name)}
                            </span>
                            <span className="flex min-w-0 flex-col">
                              <QuickViewLink clubId={club.id} className="truncate rounded font-semibold text-hmm-ink hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus">
                                {club.name}
                              </QuickViewLink>
                              <small className="truncate text-[12px] text-hmm-muted">
                                {club.club_code ?? '—'} · {club.district ?? 'No district'}
                              </small>
                            </span>
                          </span>
                        </th>
                        <td className={td}>
                          {club.champions.length ? (
                            <span className="inline-flex max-w-[200px] items-center gap-1.5 whitespace-nowrap">
                              <span className="truncate text-hmm-ink" title={club.champions[0]}>{club.champions[0]}</span>
                              {club.champions.length > 1 && (
                                <span title={club.champions.slice(1).join(', ')} className="flex-none rounded-full bg-hmm-amber-tint px-1.5 text-[10.5px] font-semibold text-hmm-amber-ink">
                                  +{club.champions.length - 1}
                                </span>
                              )}
                            </span>
                          ) : club.is_active ? (
                            <span className="text-[12.5px] font-semibold text-hmm-warn">No champion</span>
                          ) : (
                            <span className="text-hmm-muted">—</span>
                          )}
                        </td>
                        <td className={`${td} text-right tabular-nums`}>{club.gatekeepers}</td>
                        <td className={td}>
                          {!club.is_active ? (
                            <span className="text-[12.5px] text-hmm-muted">Paused</span>
                          ) : pct === null ? (
                            <span className="text-[12.5px] text-hmm-muted">No data yet</span>
                          ) : (
                            <span className="flex min-w-[150px] items-center gap-2.5" title={`${club.certified} of ${club.people} certified`}>
                              <span className="h-1.5 max-w-[120px] flex-1 overflow-hidden rounded-full bg-hmm-chart-track" aria-hidden="true">
                                <i className={`block h-full rounded-full ${good ? 'bg-hmm-ok' : 'bg-hmm-warn'}`} style={{ width: `${pct}%` }} />
                              </span>
                              <b className={`min-w-9 text-[13px] font-semibold tabular-nums ${good ? 'text-hmm-ok' : 'text-hmm-warn'}`}>{pct}%</b>
                              <span className="sr-only">, {club.certified} of {club.people} certified</span>
                            </span>
                          )}
                        </td>
                        <td className={td}>
                          <StatusPill active={club.is_active} />
                        </td>
                        <td className={`${td} text-right`}>
                          <span className="inline-flex items-center justify-end gap-1">
                            <QuickViewLink clubId={club.id} label={`View ${club.name}`} className={iconBtn}><Icon>{EYE}</Icon></QuickViewLink>
                            {club.is_active ? (
                              <Link href={`/super-admin/clubs/${club.id}/edit`} aria-label={`Edit ${club.name}`} className={iconBtn}><Icon>{PEN}</Icon></Link>
                            ) : (
                              <form action={reactivateClubFormAction}>
                                <input type="hidden" name="club_id" value={club.id} />
                                <button
                                  type="submit"
                                  aria-label={`Reactivate ${club.name}`}
                                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-hmm-subtle px-2.5 text-[12px] font-semibold text-hmm-link transition-colors hover:bg-hmm-amber-tint focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus"
                                >
                                  <Icon className="h-3.5 w-3.5">{REACTIVATE}</Icon>Reactivate
                                </button>
                              </form>
                            )}
                          </span>
                        </td>
                      </QuickViewRow>
                    )
                  })}
                </tbody>
              </table>
            </ScrollTable>
            )}

            <nav aria-label="Club pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-hmm-line px-[18px] py-3.5 text-[13px] text-hmm-ink-2 max-sm:px-4">
              <span>Showing <b className="font-semibold text-hmm-ink">{view.from}–{view.to}</b> of <b className="font-semibold text-hmm-ink">{view.total}</b> clubs</span>
              {view.pages > 1 && (
                <span className="flex items-center gap-1">
                  <PageLink href={view.page > 1 ? clubListHref(params, { page: view.page - 1 }) : null} label="Previous page">‹</PageLink>
                  {pageNumbers(view.page, view.pages).map((n, i) =>
                    n === 'gap' ? (
                      <span key={`gap${i}`} aria-hidden="true" className="px-1 text-hmm-muted">…</span>
                    ) : (
                      <PageLink key={n} href={clubListHref(params, { page: n })} current={n === view.page} label={`Page ${n}`}>{n}</PageLink>
                    ),
                  )}
                  <PageLink href={view.page < view.pages ? clubListHref(params, { page: view.page + 1 }) : null} label="Next page">›</PageLink>
                </span>
              )}
            </nav>
          </>
        )}
        </PendingArea>
      </section>
      </ClubQuickViewProvider>
      </PendingNavProvider>
    </div>
  )
}

function ClubCards({ rows }: { rows: ClubListRow[] }) {
  return (
    <ul aria-label="Clubs" className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3 p-[18px] max-sm:p-4">
      {rows.map(club => {
        const pct = club.is_active ? certifiedPct(club) : null
        return (
          <li key={club.id} className="min-w-0">
            <QuickViewLink
              clubId={club.id}
              className="flex h-full flex-col gap-1.5 rounded-[14px] border border-hmm-line bg-hmm-glass-strong p-4 transition-colors hover:border-hmm-line-strong hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
            >
              <span className="mb-1 flex items-center justify-between gap-2">
                <span aria-hidden="true" className={`grid h-10 w-10 flex-none place-items-center rounded-[10px] text-[13px] font-bold ${club.is_active ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-muted'}`}>
                  {initials(club.name)}
                </span>
                <StatusPill active={club.is_active} />
              </span>
              <b className="truncate text-[14px] font-semibold text-hmm-ink">{club.name}</b>
              <small className="truncate text-[12px] text-hmm-muted">{club.club_code ?? '—'} · {club.district ?? 'No district'}</small>
              <span className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-hmm-ink-2">
                <span><b className="font-semibold tabular-nums text-hmm-ink">{club.gatekeepers}</b> gatekeepers</span>
                <span><b className="font-semibold tabular-nums text-hmm-ink">{pct === null ? '—' : `${pct}%`}</b> certified</span>
              </span>
              <span className="mt-auto flex min-w-0 items-center gap-1.5 border-t border-hmm-line pt-2.5 text-[12.5px]">
                {club.champions.length ? (
                  <>
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-hmm-muted">Champion</span>
                    <span className="truncate text-hmm-ink">{club.champions[0]}</span>
                    {club.champions.length > 1 && (
                      <span className="flex-none rounded-full bg-hmm-amber-tint px-1.5 text-[10.5px] font-semibold text-hmm-amber-ink">+{club.champions.length - 1}</span>
                    )}
                  </>
                ) : club.is_active ? (
                  <span className="font-semibold text-hmm-warn">No champion assigned</span>
                ) : (
                  <span className="text-hmm-muted">No champion</span>
                )}
              </span>
            </QuickViewLink>
          </li>
        )
      })}
    </ul>
  )
}

function PageLink({ href, current = false, label, children }: { href: string | null; current?: boolean; label: string; children: ReactNode }) {
  const cls = 'grid h-8 min-w-8 place-items-center rounded-lg px-1 text-[13px] tabular-nums'
  if (!href) return <span aria-hidden="true" className={`${cls} text-hmm-ink-2 opacity-35`}>{children}</span>
  if (current) return <span aria-current="page" aria-label={label} className={`${cls} bg-hmm-amber font-bold text-hmm-on-amber`}>{children}</span>
  return (
    <PendingLink href={href} aria-label={label} className={`${cls} font-medium text-hmm-ink-2 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus`}>
      {children}
    </PendingLink>
  )
}
