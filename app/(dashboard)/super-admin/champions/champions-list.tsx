import Link from 'next/link'
import type { ReactNode } from 'react'
import {
  championDisplayName, championFilterChips, championListHref, clubOptions, filterChampions, pageChampions,
  type ChampionListParams, type ChampionListRow,
} from '@/lib/champion-list'
import { pageNumbers } from '@/lib/club-list'
import { ScrollTable } from '@/components/scroll-table'
import { PendingArea, PendingLink, PendingNavProvider } from '@/components/hmm/pending-nav'
import { CertChips } from '@/components/certifications/cert-chips'
import { todayDateString } from '@/lib/org-date'
import { StatusPill } from '../clubs/club-quick-view'
import { ChampionToolbar } from './champion-toolbar'
import { ChampionQuickViewLink, ChampionQuickViewProvider, ChampionQuickViewRow } from './champion-quick-view'
import { ExportListButton } from '@/components/export-list-button'

// Champions list view (portal redesign, Dec 2026). page.tsx loads every
// Champion with their figures (lib/champion-list.server.ts); this filters and
// pages them in memory (lib/champion-list.ts), like the Clubs list.

const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
const EYE = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
const PEN = <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>
const PLUS = <path d="M12 5v14M5 12h14" />
const PERSON = <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>

const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

// Phones/tablets: the table scrolls sideways inside the card with the champion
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
const iconBtn = 'grid h-8 w-8 place-items-center rounded-lg text-hmm-muted transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus'

export function ChampionsList({ all, clubs, types, params, openChampionId }: {
  all: ChampionListRow[]
  clubs: { id: string; name: string }[]
  types: { id: string; name: string; code: string; status: string }[]
  params: ChampionListParams
  /** `champion=<id>`: open the quick view on this Champion (e.g. a shared link). */
  openChampionId?: string
}) {
  const view = pageChampions(filterChampions(all, params), params.page)
  // The quick-view panel can open on any Champion shown, or on a shared link's Champion.
  const shared = openChampionId ? all.find(c => c.id === openChampionId) : undefined
  const quickRows = shared && !view.rows.includes(shared) ? [...view.rows, shared] : view.rows
  const chips = championFilterChips(params, clubs, types)
  const clearHref = championListHref(params, { q: '', status: 'all', club: '', cert: '', cstatus: '' })
  const typeMap = new Map(types.map(t => [t.id, t]))
  const today = todayDateString()

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0">
          <p className="text-[12.5px] text-hmm-muted">People &amp; clubs</p>
          <h1 className="mt-1 font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink sm:text-[30px]">Champions</h1>
          <p className="mt-1 max-w-[64ch] text-[13.5px] text-hmm-ink-2">Coordinators for each club. Each champion manages one club and its gatekeepers.</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full max-sm:[&>*]:flex-1">
          {/* Every Champion matching the search and filters, not only this page (HMM-164). */}
          <ExportListButton list="champions" filters={{ q: params.q, status: params.status, club: params.club, cert: params.cert, cstatus: params.cstatus }} total={view.total} />
          <Link
            href="/super-admin/champions/new"
            className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-hmm-amber px-4 text-[13.5px] font-semibold text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] transition-colors hover:bg-hmm-amber-hover focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
          >
            <Icon className="h-[17px] w-[17px]">{PLUS}</Icon>
            Add Champion
          </Link>
        </div>
      </section>

      <PendingNavProvider>
      <ChampionQuickViewProvider champions={quickRows} types={types} today={today}>
      <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '80ms' } as React.CSSProperties} aria-label="Champion list">
        <ChampionToolbar params={params} clubs={clubOptions(clubs, all)} types={types} championCount={all.length} />
        <PendingArea label="Updating the champion list…">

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

        {view.total === 0 ? (
          <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-muted">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{PERSON}</Icon></div>
            {all.length === 0 ? (
              <b className="text-[14px] text-hmm-ink">No champions yet.</b>
            ) : (
              <>
                <b className="text-[14px] text-hmm-ink">No champions match your filters.</b>
                <p className="max-w-[30ch] text-[12.5px]">Try a different name or clear the filters.</p>
                <PendingLink
                  href={clearHref}
                  className="mt-1 inline-flex h-10 items-center rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-4 text-[13.5px] font-semibold text-hmm-ink hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
                >
                  Clear filters
                </PendingLink>
              </>
            )}
          </div>
        ) : (
          <>
            <ScrollTable label="Champions" minWidth={900} className={PINNED_THEME}>
              <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
                <thead>
                  <tr>
                    <th scope="col" className={th}>Champion</th>
                    <th scope="col" className={th}>Assigned club</th>
                    <th scope="col" className={`${th} text-right`}>Gatekeepers</th>
                    <th scope="col" className={th}>Certifications</th>
                    <th scope="col" className={th}>Status</th>
                    <th scope="col" className={`${th} text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map(ch => {
                    const name = championDisplayName(ch.full_name, ch.title)
                    const href = `/super-admin/champions/${ch.id}`
                    return (
                      <ChampionQuickViewRow key={ch.id} championId={ch.id} className="cursor-pointer transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0">
                        <th scope="row" className={`${td} text-left font-normal`}>
                          <span className="flex min-w-[200px] max-w-[300px] items-center gap-3">
                            <span aria-hidden="true" className={`grid h-9 w-9 flex-none place-items-center rounded-full text-[12.5px] font-bold ${ch.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-subtle text-hmm-muted'}`}>
                              {initials(ch.full_name)}
                            </span>
                            {/* HMM-556: minmax(0,1fr) lets the long name/email truncate instead of
                                setting the column's minimum width, so the row's buttons fit at 1280px. */}
                            <span className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
                              <ChampionQuickViewLink championId={ch.id} title={name} className={`truncate rounded font-semibold hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus ${ch.is_active ? 'text-hmm-ink' : 'text-hmm-ink-2'}`}>
                                {name}
                              </ChampionQuickViewLink>
                              <small className="truncate text-[12px] text-hmm-muted" title={ch.email}>{ch.email}</small>
                            </span>
                          </span>
                        </th>
                        <td className={td}>
                          {ch.club ? (
                            <span className="grid min-w-[140px] max-w-[240px] grid-cols-[minmax(0,1fr)]">
                              <b className="truncate font-medium text-hmm-ink" title={ch.club.name}>{ch.club.name}</b>
                              <small className="truncate text-[12px] text-hmm-muted">
                                {ch.club.district ?? 'No district'}
                                {!ch.club.is_active && <> · <span className="font-semibold text-hmm-warn">Club paused</span></>}
                              </small>
                            </span>
                          ) : (
                            <span className="text-[12.5px] text-hmm-muted">No club assigned</span>
                          )}
                        </td>
                        <td className={`${td} text-right tabular-nums`}>{ch.club ? ch.gatekeepers : '—'}</td>
                        <td className={td}>
                          {/* Story 10.12 Sc01; only Super Admins can renew a Champion's certificate (Story 10.7 Sc01). */}
                          <CertChips certs={ch.certs} types={typeMap} today={today} renewBase={href} theme="hmm" />
                        </td>
                        <td className={td}>
                          <StatusPill active={ch.is_active} inactiveLabel="Inactive" />
                        </td>
                        <td className={`${td} text-right`}>
                          <span className="inline-flex items-center justify-end gap-1">
                            <ChampionQuickViewLink championId={ch.id} label={`View ${ch.full_name}`} className={iconBtn}><Icon>{EYE}</Icon></ChampionQuickViewLink>
                            {/* Same two actions on every row, active or not (design). Reactivating is on the champion page, which asks first. */}
                            <Link href={`${href}/edit`} aria-label={`Edit ${ch.full_name}`} className={iconBtn}><Icon>{PEN}</Icon></Link>
                          </span>
                        </td>
                      </ChampionQuickViewRow>
                    )
                  })}
                </tbody>
              </table>
            </ScrollTable>

            <nav aria-label="Champion pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-hmm-line px-[18px] py-3.5 text-[13px] text-hmm-ink-2 max-sm:px-4">
              <span>Showing <b className="font-semibold text-hmm-ink">{view.from}–{view.to}</b> of <b className="font-semibold text-hmm-ink">{view.total}</b> champions</span>
              {view.pages > 1 && (
                <span className="flex items-center gap-1">
                  <PageLink href={view.page > 1 ? championListHref(params, { page: view.page - 1 }) : null} label="Previous page">‹</PageLink>
                  {pageNumbers(view.page, view.pages).map((n, i) =>
                    n === 'gap' ? (
                      <span key={`gap${i}`} aria-hidden="true" className="px-1 text-hmm-muted">…</span>
                    ) : (
                      <PageLink key={n} href={championListHref(params, { page: n })} current={n === view.page} label={`Page ${n}`}>{n}</PageLink>
                    ),
                  )}
                  <PageLink href={view.page < view.pages ? championListHref(params, { page: view.page + 1 }) : null} label="Next page">›</PageLink>
                </span>
              )}
            </nav>
          </>
        )}
        </PendingArea>
      </section>
      </ChampionQuickViewProvider>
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
