// Champion dashboard: active vs. inactive Gatekeepers (donut and key).

import { percentOf } from '@/lib/champion/dashboard'
import { DASHBOARD_TEXT, fill } from '@/lib/champion/text'
import { CARD, CardHead } from './dashboard-ui'
import { LoadError } from '@/components/load-error'

const T = DASHBOARD_TEXT.overview
const R = 62
const C = 2 * Math.PI * R

/** null: couldn't be read, so the card says so (HMM-631). */
export function GatekeepersOverview({ active, inactive }: { active: number | null; inactive: number | null }) {
  if (active === null || inactive === null) {
    return (
      <article className={CARD} style={{ '--d': '360ms' } as React.CSSProperties}>
        <CardHead title={T.title} sub={T.sub} />
        <LoadError className="py-6" />
      </article>
    )
  }
  const total = active + inactive
  const arc = total ? (active / total) * C : 0
  const rows = [
    { label: T.active, n: active, tone: 'bg-hmm-amber' },
    { label: T.inactive, n: inactive, tone: 'bg-hmm-chart-none' },
  ]

  return (
    <article className={CARD} style={{ '--d': '360ms' } as React.CSSProperties}>
      <CardHead title={T.title} sub={T.sub} />
      <div className="flex flex-wrap items-center gap-[22px]">
        <div role="img" aria-label={fill(T.chart, { a: active, i: inactive })} className="relative h-[156px] w-[156px] flex-none">
          <svg viewBox="0 0 156 156" aria-hidden="true" className="h-full w-full -rotate-90">
            <circle cx="78" cy="78" r={R} fill="none" strokeWidth="18" className="stroke-hmm-chart-none" />
            {arc > 0 && <circle cx="78" cy="78" r={R} fill="none" strokeWidth="18" strokeDasharray={`${arc} ${C}`} className="stroke-hmm-amber" />}
          </svg>
          <div aria-hidden="true" className="absolute inset-0 grid place-content-center text-center">
            <b className="font-[family-name:var(--font-jakarta)] text-[30px] font-extrabold leading-none tabular-nums text-hmm-ink">{total.toLocaleString()}</b>
            <span className="mx-auto mt-1 max-w-[88px] text-[11.5px] leading-[1.25] text-hmm-muted">{T.total}</span>
          </div>
        </div>
        <ul className="m-0 flex min-w-[160px] flex-1 list-none flex-col gap-[9px] p-0">
          {rows.map(r => (
            <li key={r.label} className="flex items-center gap-2 text-[13px] leading-normal">
              <i aria-hidden="true" className={`h-[9px] w-[9px] flex-none rounded-[3px] ${r.tone}`} />
              {r.label}
              <span className="ml-auto font-semibold tabular-nums">{r.n.toLocaleString()}</span>
              <span className="w-[38px] text-right tabular-nums text-hmm-muted">{percentOf(r.n, total)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  )
}
