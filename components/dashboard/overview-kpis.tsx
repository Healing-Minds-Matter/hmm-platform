// Super Admin dashboard, top of the page (portal redesign, Nov 2026): the page
// header and four figure cards. Every number comes from lib/dashboard-kpis.ts;
// nothing here is sample data.

import { formatOrgDate } from '@/lib/org-date'
import type { DashboardKpis, MonthCount } from '@/lib/dashboard-kpis'
import { LoadError } from '@/components/load-error'

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function monthName(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })
}

// ── Header ────────────────────────────────────────────────────────────────────

/** `activeClubs`: null when it couldn't be read (the count is left out). */
export function OverviewHeader({ activeClubs }: { activeClubs: number | null }) {
  const today = formatOrgDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, 'en-GB')
  return (
    <section className="hmm-rise flex flex-wrap items-end gap-4">
      <div>
        <p className="flex flex-wrap items-center gap-2 text-[12.5px] text-hmm-muted">
          {activeClubs !== null && (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold text-hmm-ok">
                <i aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-hmm-ok shadow-[0_0_0_3px_var(--hmm-ok-soft)]" />
                {plural(activeClubs, 'club')} active
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{today}</span>
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink sm:text-[30px]">
          Overview
        </h1>
      </div>
    </section>
  )
}

// ── Card frame ────────────────────────────────────────────────────────────────

const ICONS = {
  cert: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  club: <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
}

function KpiCard({ icon, label, delay, children }: { icon: keyof typeof ICONS; label: string; delay: number; children: React.ReactNode }) {
  return (
    <article className="hmm-card hmm-rise flex min-w-0 flex-col p-2" style={{ '--d': `${delay}ms` } as React.CSSProperties}>
      <h2 className="flex items-center gap-2 px-2.5 pb-3 pt-2.5 font-[family-name:var(--font-inter)]! text-[13.5px] font-semibold! tracking-normal! text-hmm-ink">
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">{ICONS[icon]}</svg>
        </span>
        {label}
      </h2>
      <div className="grid min-h-[116px] flex-1 grid-cols-[minmax(0,1fr)_auto] content-end gap-x-3 gap-y-2.5 rounded-[14px] border border-hmm-line bg-hmm-inset p-4">
        {children}
      </div>
    </article>
  )
}

function Figure({ value, unit }: { value: string; unit: string }) {
  return (
    <p className="col-start-1 flex items-baseline gap-1.5 whitespace-nowrap font-[family-name:var(--font-jakarta)] text-[32px] font-extrabold leading-none tracking-[-0.02em] text-hmm-ink tabular-nums">
      {value}
      <small className="whitespace-normal font-[family-name:var(--font-inter)] text-[13px] font-medium tracking-normal text-hmm-muted">{unit}</small>
    </p>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="col-span-2 text-[12.5px] text-hmm-muted">{children}</p>
}

function Up({ n }: { n: number }) {
  return <span className="font-semibold text-hmm-ok">▲ {n.toLocaleString()}</span>
}

// ── Small graphics (decorative; the same figures are in the text) ─────────────

function Ring({ pct }: { pct: number | null }) {
  return (
    <div aria-hidden="true" className="relative col-start-2 row-start-1 h-14 w-14 self-start">
      <svg viewBox="0 0 56 56" className="h-full w-full -rotate-90">
        <circle cx="28" cy="28" r="22" fill="none" strokeWidth="6" className="stroke-hmm-chart-track" />
        <circle cx="28" cy="28" r="22" fill="none" strokeWidth="6" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct ?? 0} 100`} className="stroke-hmm-chart-ok" />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-[family-name:var(--font-jakarta)] text-[12.5px] font-bold text-hmm-ink">
        {pct === null ? '–' : `${Math.round(pct)}%`}
      </span>
    </div>
  )
}

function MonthBars({ months }: { months: MonthCount[] }) {
  const max = Math.max(1, ...months.map(m => m.count))
  return (
    <div aria-hidden="true" className="col-start-2 row-start-1 flex h-[46px] items-end gap-1 self-start">
      {months.map((m, i) => (
        <i
          key={m.month}
          title={`${monthName(m.month)}: ${m.count}`}
          className={`hmm-grow w-[7px] rounded-[3px] ${i === months.length - 1 ? 'bg-hmm-amber' : 'bg-hmm-chart-bar'}`}
          style={{ height: `${Math.max(8, (m.count / max) * 100)}%`, '--d': `${300 + i * 60}ms` } as React.CSSProperties}
        />
      ))}
    </div>
  )
}

function Gauge({ pct }: { pct: number | null }) {
  return (
    <div aria-hidden="true" className="col-start-2 row-start-1 h-[62px] w-[110px] self-start">
      <svg viewBox="0 0 110 62" className="h-full w-full overflow-visible">
        <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-hmm-chart-track" />
        <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct ?? 0} 100`} className="stroke-hmm-chart-ok" />
        <text x="55" y="54" textAnchor="middle" className="fill-hmm-ink font-[family-name:var(--font-jakarta)] text-[15px] font-extrabold">
          {pct === null ? '–' : `${Math.round(pct)}%`}
        </text>
      </svg>
    </div>
  )
}

// ── The four cards ────────────────────────────────────────────────────────────

/** `kpis`: null when the figures couldn't be read; each card says so (HMM-631). */
export function KpiCards({ kpis }: { kpis: DashboardKpis | null }) {
  if (!kpis) {
    const cards: [keyof typeof ICONS, string][] = [['cert', 'Certified gatekeepers'], ['user', 'Champions'], ['club', 'Active clubs'], ['clock', 'Certification health']]
    return (
      <section aria-label="Key figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([icon, label], i) => (
          <KpiCard key={label} icon={icon} label={label} delay={60 * (i + 1)}>
            <LoadError className="col-span-2" />
          </KpiCard>
        ))}
      </section>
    )
  }
  const { clubs, gatekeepers, champions, health } = kpis
  const certifiedPct = gatekeepers.total ? (gatekeepers.certified / gatekeepers.total) * 100 : null
  const clubsPct = clubs.total ? (clubs.active / clubs.total) * 100 : null
  const share = (n: number) => (health.total ? `${(n / health.total) * 100}%` : '0%')
  const legend: { n: number; label: string; tone: string }[] = [
    { n: health.expiringSoon, label: 'expiring', tone: 'bg-hmm-amber' },
    { n: health.expired, label: 'expired', tone: 'bg-hmm-chart-err' },
    { n: health.none, label: 'not certified', tone: 'bg-hmm-chart-none' },
  ]

  return (
    <section aria-label="Key figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard icon="cert" label="Certified gatekeepers" delay={60}>
        <Figure value={gatekeepers.certified.toLocaleString()} unit={`of ${gatekeepers.total.toLocaleString()}`} />
        <Ring pct={certifiedPct} />
        <Note>
          {gatekeepers.newlyCertifiedThisMonth > 0
            ? <><Up n={gatekeepers.newlyCertifiedThisMonth} /> newly certified this month</>
            : 'No one newly certified this month'}
        </Note>
      </KpiCard>

      <KpiCard icon="user" label="Champions" delay={120}>
        <Figure value={champions.active.toLocaleString()} unit="active" />
        <MonthBars months={champions.perMonth} />
        <Note>
          {champions.newThisMonth > 0 ? <><Up n={champions.newThisMonth} /> new this month</> : 'None new this month'}
          {' · '}{plural(clubs.active, 'club')}
        </Note>
      </KpiCard>

      <KpiCard icon="club" label="Active clubs" delay={180}>
        <Figure value={clubs.active.toLocaleString()} unit={`of ${clubs.total.toLocaleString()}`} />
        <Gauge pct={clubsPct} />
        <Note>
          {clubs.paused > 0
            ? <span className="font-semibold text-hmm-ink-2">● {clubs.paused.toLocaleString()} paused</span>
            : 'None paused'}
        </Note>
      </KpiCard>

      <KpiCard icon="clock" label="Certification health" delay={240}>
        <Figure value={health.certifiedPct === null ? '–' : `${health.certifiedPct}%`} unit="certified" />
        <div
          role="img"
          aria-label={`Gatekeepers: ${health.valid} certified, ${health.expiringSoon} expiring within 90 days, ${health.expired} expired, ${health.none} not certified`}
          className="col-span-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-hmm-subtle"
        >
          {health.total > 0 && (
            <>
              <span className="h-full bg-hmm-chart-ok" style={{ width: share(health.valid) }} />
              <span className="h-full bg-hmm-amber" style={{ width: share(health.expiringSoon) }} />
              <span className="h-full bg-hmm-chart-err" style={{ width: share(health.expired) }} />
              <span className="h-full bg-hmm-chart-none" style={{ width: share(health.none) }} />
            </>
          )}
        </div>
        <p className="col-span-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-hmm-ink-2">
          {legend.map(l => (
            <span key={l.label} className="inline-flex items-center gap-1.5">
              <i aria-hidden="true" className={`inline-block h-2 w-2 rounded-[2px] ${l.tone}`} />
              {l.n.toLocaleString()} {l.label}
            </span>
          ))}
        </p>
      </KpiCard>
    </section>
  )
}
