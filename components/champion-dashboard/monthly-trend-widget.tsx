// Champion dashboard: new Gatekeepers in each of the last 6 months, this month
// highlighted.

import type { MonthlyCount } from '@/actions/champion-dashboard'
import { DASHBOARD_TEXT } from '@/lib/champion/text'
import { CARD, CardHead } from './dashboard-ui'
import { LoadError } from '@/components/load-error'

const T = DASHBOARD_TEXT.trend

/** `data`: null when it couldn't be read, so the card says so (HMM-631). */
export function MonthlyTrendWidget({ data }: { data: MonthlyCount[] | null }) {
  if (!data) {
    return (
      <article className={CARD} style={{ '--d': '420ms' } as React.CSSProperties}>
        <CardHead title={T.title} sub={T.sub} />
        <LoadError className="py-6" />
      </article>
    )
  }
  const max = Math.max(1, ...data.map(d => d.count))

  return (
    <article className={CARD} style={{ '--d': '420ms' } as React.CSSProperties}>
      <CardHead title={T.title} sub={T.sub} />
      <div role="img" aria-label={data.map(d => `${d.month} ${d.count}`).join(', ')} className="grid min-h-[170px] flex-1 grid-cols-6 items-end gap-2">
        {data.map(({ month, count }, i) => (
          <div key={i} aria-hidden="true" className="flex flex-col items-center gap-1.5">
            <b className="text-[13px] leading-normal tabular-nums">{count}</b>
            <i
              className={`hmm-grow w-[min(34px,80%)] rounded-[8px_8px_3px_3px] ${i === data.length - 1 ? 'bg-hmm-amber' : 'bg-hmm-chart-bar'}`}
              style={{ height: `${Math.max(3, (count / max) * 120)}px`, '--d': `${500 + i * 60}ms` } as React.CSSProperties}
            />
            <span className="text-[12px] leading-normal text-hmm-muted">{month}</span>
          </div>
        ))}
      </div>
    </article>
  )
}
