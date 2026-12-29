// Champion dashboard: the four figure cards. Every number is the club's real
// data (actions/champion-dashboard.ts and loadCertificationFigures); the small
// graphics repeat figures that are also given in words.

import type { ReactNode } from 'react'
import { Icon } from '@/components/hmm/ui'
import { CI } from '@/components/champion/shell-icons'
import type { MonthlyCount } from '@/actions/champion-dashboard'
import { percentOf, type CertificationHealth } from '@/lib/champion/dashboard'
import { DASHBOARD_TEXT, fill } from '@/lib/champion/text'
import { LoadError } from '@/components/load-error'

const T = DASHBOARD_TEXT.kpi
const PLUS = <path d="M12 5v14M5 12h14" />

function KpiCard({ icon, label, delay, children }: { icon: ReactNode; label: string; delay: number; children: ReactNode }) {
  return (
    <article className="hmm-card hmm-rise flex min-w-0 flex-col p-2 max-[641px]:p-[18px]" style={{ '--d': `${delay}ms` } as React.CSSProperties}>
      <h2 className="m-0 flex items-center gap-2 px-2.5 pb-3 pt-2.5 font-[family-name:var(--font-inter)]! text-[13.5px] font-semibold! leading-normal tracking-normal! text-hmm-ink">
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink">
          <Icon>{icon}</Icon>
        </span>
        {label}
      </h2>
      <div className="grid min-h-[116px] flex-1 grid-cols-[minmax(0,1fr)_auto] content-end gap-x-3 gap-y-2.5 rounded-[14px] border border-hmm-line bg-hmm-inset p-4">
        {children}
      </div>
    </article>
  )
}

function Figure({ value, unit }: { value: string; unit?: string }) {
  return (
    <p className="col-start-1 m-0 flex items-baseline gap-1.5 whitespace-nowrap font-[family-name:var(--font-jakarta)] text-[32px] font-extrabold leading-none tracking-[-0.02em] text-hmm-ink tabular-nums">
      {value}
      {unit && <small className="ml-1 whitespace-normal font-[family-name:var(--font-inter)] text-[13px] font-medium tracking-normal text-hmm-muted">{unit}</small>}
    </p>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="col-span-2 m-0 text-[12.5px] leading-normal text-hmm-muted">{children}</p>
}

/** Half-circle gauge with the percentage in the middle. */
function Gauge({ pct }: { pct: number }) {
  return (
    <div role="img" aria-label={fill(T.activeGauge, { pct })} className="col-start-2 row-start-1 h-[62px] w-[110px] self-start">
      <svg viewBox="0 0 110 62" aria-hidden="true" className="h-full w-full overflow-visible">
        <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-hmm-chart-track" />
        {pct > 0 && <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} className="stroke-hmm-chart-ok" />}
        <text x="55" y="54" textAnchor="middle" className="fill-hmm-ink font-[family-name:var(--font-jakarta)] text-[15px] font-extrabold">{pct}%</text>
      </svg>
    </div>
  )
}

/** The last 6 months of new Gatekeepers, this month highlighted (same figures as the trend card). */
function MonthBars({ months }: { months: MonthlyCount[] }) {
  const max = Math.max(1, ...months.map(m => m.count))
  return (
    <div aria-hidden="true" className="col-start-2 row-start-1 flex h-[46px] items-end gap-1 self-start">
      {months.map((m, i) => (
        <i
          key={i}
          className={`hmm-grow w-[7px] rounded-[3px] ${i === months.length - 1 ? 'bg-hmm-amber' : 'bg-hmm-chart-bar'}`}
          style={{ height: `${Math.max(8, (m.count / max) * 100)}%`, '--d': `${300 + i * 60}ms` } as React.CSSProperties}
        />
      ))}
    </div>
  )
}

/** A figure that is null couldn't be read: its card says so (HMM-631). */
export function KpiCards({ active, inactive, newThisMonth, months, health }: {
  active: number | null
  inactive: number | null
  newThisMonth: number | null
  months: MonthlyCount[] | null
  health: CertificationHealth | null
}) {
  const failed = <LoadError className="col-span-2" />
  const total = active !== null && inactive !== null ? active + inactive : null
  const share = (n: number) => `${health?.total ? (n / health.total) * 100 : 0}%`
  const legend = health ? [
    { text: fill(T.expiringSoon, { n: health.expiringSoon }), tone: 'bg-hmm-amber' },
    { text: fill(T.expired, { n: health.expired }), tone: 'bg-hmm-chart-err' },
    { text: fill(T.withNone, { n: health.none }), tone: 'bg-hmm-chart-none' },
  ] : []

  return (
    <section aria-label={DASHBOARD_TEXT.keyFigures} className="grid grid-cols-1 gap-4 min-[641px]:grid-cols-2 min-[1181px]:grid-cols-4">
      <KpiCard icon={CI.gk} label={T.active} delay={60}>
        {active === null || total === null ? failed : (
          <>
            <Figure value={active.toLocaleString()} unit={fill(T.ofTotal, { n: total.toLocaleString() })} />
            <Gauge pct={percentOf(active, total)} />
            <Note>{T.activeNote}</Note>
          </>
        )}
      </KpiCard>

      <KpiCard icon={CI.user} label={T.inactive} delay={120}>
        {inactive === null ? failed : (
          <>
            <Figure value={inactive.toLocaleString()} />
            <Note>{T.inactiveNote}</Note>
          </>
        )}
      </KpiCard>

      <KpiCard icon={PLUS} label={T.newThisMonth} delay={180}>
        {newThisMonth === null ? failed : (
          <>
            <Figure value={newThisMonth.toLocaleString()} />
            {months && <MonthBars months={months} />}
            <Note>{T.newNote}</Note>
          </>
        )}
      </KpiCard>

      <KpiCard icon={CI.cert} label={T.health} delay={240}>
        {health === null ? failed : <>
        <Figure value={health.certifiedPct === null ? '–' : `${health.certifiedPct}%`} unit={T.certified} />
        <div aria-hidden="true" className="col-span-2 flex h-2 gap-0.5 self-center overflow-hidden rounded-full bg-hmm-subtle">
          {health.total > 0 && (
            <>
              <span className="h-full bg-hmm-chart-ok" style={{ width: share(health.valid) }} />
              <span className="h-full bg-hmm-amber" style={{ width: share(health.expiringSoon) }} />
              <span className="h-full bg-hmm-chart-err" style={{ width: share(health.expired) }} />
              <span className="h-full bg-hmm-chart-none" style={{ width: share(health.none) }} />
            </>
          )}
        </div>
        <p className="col-span-2 m-0 flex flex-wrap gap-x-3 gap-y-1 text-[12px] leading-normal text-hmm-ink-2">
          {legend.map(l => (
            <span key={l.tone}>
              <i aria-hidden="true" className={`mr-[5px] inline-block h-2 w-2 rounded-[2px] ${l.tone}`} />
              {l.text}
            </span>
          ))}
        </p>
        {/* Unlike the three cards before it, this one counts the club's Champions too. */}
        <Note>{T.includesChampions}</Note>
        </>}
      </KpiCard>
    </section>
  )
}
