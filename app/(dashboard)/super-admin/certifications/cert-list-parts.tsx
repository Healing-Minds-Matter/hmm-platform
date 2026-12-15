import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'

// Certifications list view, top of the page (portal redesign, Dec 2026): the
// page header, the three figure cards and the tab bar. Every number is passed
// in from the page, which reads it from the database; nothing here is sample data.

export const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
export const CERT = <><circle cx="12" cy="9" r="6" /><path d="m8.5 14-1.5 8 5-3 5 3-1.5-8" /></>
const PEOPLE = <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>
const INBOX = <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" /></>
const PLUS = <path d="M12 5v14M5 12h14" />

export const BASE = '/super-admin/certifications'

export function CertificationsHeader() {
  return (
    <section className="hmm-rise flex flex-wrap items-end gap-4">
      <div className="min-w-0">
        <h1 className="font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink sm:text-[30px]">Certifications</h1>
        <p className="mt-1 max-w-[64ch] text-[13.5px] text-hmm-ink-2">Set up and manage every certification HMM recognises.</p>
      </div>
      <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full max-sm:[&>*]:flex-1">
        <Link
          href={`${BASE}/new`}
          className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-hmm-amber px-4 text-[13.5px] font-semibold text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] transition-colors hover:bg-hmm-amber-hover focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
        >
          <Icon className="h-[17px] w-[17px]">{PLUS}</Icon>
          New certification type
        </Link>
      </div>
    </section>
  )
}

function KpiCard({ icon, label, hot = false, delay, value, children }: {
  icon: ReactNode; label: string; hot?: boolean; delay: number; value: number; children: ReactNode
}) {
  return (
    <article className="hmm-card hmm-rise flex min-w-0 flex-col p-2" style={{ '--d': `${delay}ms` } as CSSProperties}>
      <h2 className="flex items-center gap-2 px-2.5 pb-3 pt-2.5 font-[family-name:var(--font-inter)]! text-[13.5px] font-semibold! tracking-normal! text-hmm-ink">
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink">
          <Icon>{icon}</Icon>
        </span>
        {label}
      </h2>
      <div className="flex min-h-[104px] flex-1 flex-col justify-between gap-2.5 rounded-[14px] border border-hmm-line bg-hmm-inset p-4">
        <p className={`font-[family-name:var(--font-jakarta)] text-[32px] font-extrabold leading-none tracking-[-0.02em] tabular-nums ${hot ? 'text-hmm-amber-ink' : 'text-hmm-ink'}`}>
          {value.toLocaleString()}
        </p>
        <p className="text-[12.5px] text-hmm-muted">{children}</p>
      </div>
    </article>
  )
}

/** `waiting` is null for someone who may not review self-reported
 *  certifications (that card is then hidden). */
export function CertKpis({ types, holding, waiting }: {
  types: { active: number; retiring: number; retired: number }
  holding: number
  waiting: number | null
}) {
  const total = types.active + types.retiring + types.retired
  return (
    <section aria-label="Certification figures" className={`grid grid-cols-1 gap-4 ${waiting === null ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
      <KpiCard icon={CERT} label="Certification types" delay={40} value={total}>
        {types.active} active · {types.retiring} retiring · {types.retired} retired
      </KpiCard>
      <KpiCard icon={PEOPLE} label="People holding a certificate" delay={80} value={holding}>
        Active Champions and Gatekeepers in active clubs
      </KpiCard>
      {waiting !== null && (
        <KpiCard icon={INBOX} label="Waiting for review" delay={120} value={waiting} hot={waiting > 0}>
          Self-reported, from other organisations
          {waiting > 0 && (
            <> <Link href={`${BASE}/reviews`} className="whitespace-nowrap rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">Review now →</Link></>
          )}
        </KpiCard>
      )}
    </section>
  )
}

/** The Types / Reviews / Audit history tabs. Each tab is its own page, so
 *  they're links; `reviews` is null when the Reviews tab isn't available. */
export function CertTabBar({ current, typeCount, reviews }: {
  current: 'types' | 'reviews' | 'audit'
  typeCount: number
  reviews: number | null
}) {
  const tabs: { key: typeof current; label: string; href: string; count: number | null; hot?: boolean }[] = [
    { key: 'types', label: 'Types', href: BASE, count: typeCount },
    ...(reviews !== null ? [{ key: 'reviews' as const, label: 'Reviews', href: `${BASE}/reviews`, count: reviews, hot: true }] : []),
    { key: 'audit', label: 'Audit history', href: `${BASE}/audit`, count: null },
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
                {t.count}{t.hot && <span className="sr-only"> waiting</span>}
              </em>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
