import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { ScrollTable } from '@/components/scroll-table'
import { Badge } from '@/components/certifications/cert-ui'
import { CI } from '@/components/champion/shell-icons'
import { programmePeriodLabel, typeStatusBadge, validityLabel, type CertificationTypeRow } from '@/lib/certification-types'
import { LoadErrorState } from '@/components/load-error'
import type { ClubTypeFigures } from './types-figures'

// Champion Certifications, Types tab (Champion redesign 8; design: the
// prototype's Certifications page). Champion copies of the Super Admin
// Certifications parts (super-admin/certifications/cert-list-parts.tsx and
// types-list.tsx) and of the dashboard's gauge: view only, no type pages or
// actions, and the Champion's own words. Every number is passed in from the page.

export const BASE = '/champion/certifications'

export const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
// The sidebar's icons, as in the design.
const CERT = CI.cert
const PEOPLE = CI.gk
const INBOX = <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" /></>

const LINK = 'whitespace-nowrap rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

function KpiCard({ icon, label, delay, value, hot = false, extra, children }: {
  icon: ReactNode; label: string; delay: number; value: number; hot?: boolean; extra?: ReactNode; children: ReactNode
}) {
  return (
    <article className="hmm-card hmm-rise flex min-w-0 flex-col p-2" style={{ '--d': `${delay}ms` } as CSSProperties}>
      <h2 className="m-0 flex items-center gap-2 px-2.5 pb-3 pt-2.5 font-[family-name:var(--font-inter)]! text-[13.5px] font-semibold! tracking-normal! text-hmm-ink">
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink">
          <Icon>{icon}</Icon>
        </span>
        {label}
      </h2>
      <div className="grid min-h-[104px] flex-1 grid-cols-[minmax(0,1fr)_auto] content-between gap-x-3 gap-y-2.5 rounded-[14px] border border-hmm-line bg-hmm-inset p-4">
        <p className={`col-start-1 m-0 font-[family-name:var(--font-jakarta)] text-[32px] font-extrabold leading-none tracking-[-0.02em] tabular-nums ${hot ? 'text-hmm-amber-ink' : 'text-hmm-ink'}`}>
          {value.toLocaleString()}
        </p>
        {extra}
        <p className="col-span-2 m-0 text-[12.5px] leading-normal text-hmm-muted">{children}</p>
      </div>
    </article>
  )
}

/** Half-circle gauge (the Champion dashboard's). The card says the same in words. */
function Gauge({ pct }: { pct: number }) {
  return (
    <div aria-hidden="true" className="col-start-2 row-start-1 h-[50px] w-[88px] self-start">
      <svg viewBox="0 0 110 62" className="h-full w-full overflow-visible">
        <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-hmm-chart-track" />
        {pct > 0 && <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} className="stroke-hmm-chart-ok" />}
        <text x="55" y="54" textAnchor="middle" className="fill-hmm-ink font-[family-name:var(--font-jakarta)] text-[17px] font-extrabold">{pct}%</text>
      </svg>
    </div>
  )
}

/**
 * The key figures. A card is left out when its figure isn't available:
 * `types` without permission to view types, `club` without permission to view
 * Gatekeepers' certifications, `waiting` without permission to review.
 * `onReviews`: on the Reviews page itself, so no "Review now" link (as in the prototype).
 */
export function ChampionCertKpis({ types, club, waiting, onReviews = false }: {
  types: { inUse: number; retired: number } | null
  club: ClubTypeFigures | null
  waiting: number | null
  onReviews?: boolean
}) {
  const cards = [types, club, waiting].filter(x => x !== null).length
  if (cards === 0) return null
  return (
    <section aria-label="Key figures" className={`grid grid-cols-1 gap-4 ${cards === 3 ? 'md:grid-cols-3' : cards === 2 ? 'md:grid-cols-2' : ''}`}>
      {types && (
        <KpiCard icon={CERT} label="Certification types" delay={40} value={types.inUse}>
          {types.retired.toLocaleString()} retired
        </KpiCard>
      )}
      {club && (
        <KpiCard icon={PEOPLE} label="People holding one" delay={80} value={club.certified} extra={<Gauge pct={club.pct} />}>
          {club.pct}% of {club.people.toLocaleString()} active people in your club
        </KpiCard>
      )}
      {waiting !== null && (
        <KpiCard icon={INBOX} label="Waiting for review" delay={120} value={waiting} hot={waiting > 0}>
          Added by your Gatekeepers
          {waiting > 0 && !onReviews && <> <Link href={`${BASE}/reviews`} className={LINK}>Review now <span aria-hidden="true">→</span></Link></>}
        </KpiCard>
      )}
    </section>
  )
}

/** The Certification types / Reviews tabs. Each tab is its own page, so they're
 *  links; `reviews` is null when the Reviews tab isn't available. */
export function ChampionCertTabBar({ current, typeCount, reviews }: {
  current: 'types' | 'reviews'
  typeCount: number | null
  reviews: number | null
}) {
  const tabs: { key: typeof current; label: string; href: string; count: number | null; hot?: boolean }[] = [
    { key: 'types', label: 'Certification types', href: BASE, count: typeCount },
    ...(reviews !== null ? [{ key: 'reviews' as const, label: 'Reviews', href: `${BASE}/reviews`, count: reviews, hot: true }] : []),
  ]
  return (
    <nav aria-label="Certifications" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-hmm-line px-5 pt-1.5 max-sm:px-3">
      {tabs.map(t => {
        const selected = t.key === current
        return (
          <Link
            key={t.key}
            href={t.href}
            aria-current={selected ? 'page' : undefined}
            className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-[13.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hmm-focus ${
              selected ? 'border-hmm-amber font-semibold text-hmm-ink' : 'border-transparent font-medium text-hmm-ink-2 hover:text-hmm-ink'
            }`}
          >
            {t.label}
            {!!t.count && (
              <em className={`rounded-full px-2 py-px text-[11.5px] not-italic tabular-nums ${
                t.hot ? 'bg-hmm-amber font-bold text-hmm-on-amber' : selected ? 'bg-hmm-amber-tint font-semibold text-hmm-amber-ink' : 'bg-hmm-subtle font-semibold text-hmm-muted'
              }`}>
                {t.count}{t.hot && <span className="sr-only"> waiting for review</span>}
              </em>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

// Phones/tablets: the table scrolls sideways inside the card with the name
// column pinned (ScrollTable), on the theme's own solid background.
const PINNED_THEME = [
  'relative',
  'max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!',
].join(' ')

const th = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const td = 'border-b border-hmm-line px-[18px] py-3 align-middle'

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-muted">
      <div aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{CERT}</Icon></div>
      <b className="text-[14px] text-hmm-ink">{children}</b>
    </div>
  )
}

/** The certification types, view only. `holders` is null when the Champion
 *  can't see their Gatekeepers' certifications (the column is left out).
 *  `failed`: a read failed, so the error is shown, not an empty list (HMM-631). */
export function ChampionTypesList({ types, holders, failed = false }: { types: CertificationTypeRow[] | null; holders: Record<string, number> | null; failed?: boolean }) {
  if (failed) return <LoadErrorState />
  if (types === null) return <Message>You don’t have permission to view certification types.</Message>
  if (types.length === 0) return <Message>No certification types yet.</Message>
  return (
    <ScrollTable label="Certification types" minWidth={holders ? 780 : 680} className={PINNED_THEME}>
      <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
        <thead>
          <tr>
            <th scope="col" className={th}>Certification</th>
            <th scope="col" className={th}>Code</th>
            <th scope="col" className={th}>Validity</th>
            <th scope="col" className={th}>Offered</th>
            <th scope="col" className={th}>Status</th>
            {holders && <th scope="col" className={`${th} text-right`}>Holders</th>}
          </tr>
        </thead>
        <tbody>
          {types.map(t => {
            const off = t.status === 'retired'
            const s = typeStatusBadge(t)
            return (
              <tr key={t.id} className="[&:last-child>*]:border-b-0">
                <th scope="row" className={`${td} text-left font-normal`}>
                  <span className="flex min-w-[200px] max-w-[320px] items-center gap-3">
                    <span aria-hidden="true" className={`grid h-9 w-9 flex-none place-items-center rounded-[10px] ${off ? 'bg-hmm-subtle text-hmm-muted' : 'bg-hmm-navy-soft text-hmm-navy'}`}>
                      <Icon>{CERT}</Icon>
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className={`font-semibold ${off ? 'text-hmm-ink-2' : 'text-hmm-ink'}`}>{t.name}</span>
                      {t.created_from_existing && <small className="text-[12px] text-hmm-muted">Created from earlier certification records</small>}
                    </span>
                  </span>
                </th>
                <td className={td}>
                  <code className="whitespace-nowrap rounded-md bg-hmm-subtle px-[7px] py-0.5 font-mono text-[12px] font-semibold text-hmm-ink">{t.code}</code>
                </td>
                <td className={`${td} whitespace-nowrap`}>{validityLabel(t)}</td>
                <td className={`${td} whitespace-nowrap text-hmm-ink-2`}>{programmePeriodLabel(t)}</td>
                <td className={td}><Badge tone={s.tone} theme="hmm">{s.label}</Badge></td>
                {holders && <td className={`${td} text-right font-bold tabular-nums`}>{(holders[t.id] ?? 0).toLocaleString()}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
    </ScrollTable>
  )
}
