'use client'

// Story 2.1 #1: active Gatekeepers per active club, most first, with the
// count on hover and a View all table when there are more clubs than fit.
// Portal redesign (Nov 2026) look.

import { useState } from 'react'
import Link from 'next/link'
import { countTickStep } from '@/lib/chart-scale'
import type { BarItem } from '@/actions/dashboard'
import { ClubTableModal } from '@/components/dashboard/club-table-modal'

const MAX_VISIBLE = 7
// The chart grows to fill the card when the card beside it is taller.
const MIN_CHART_HEIGHT = 180

function VerticalBar({ item, scaleMax, index }: { item: BarItem; scaleMax: number; index: number }) {
  const pct = scaleMax > 0 ? Math.max((item.count / scaleMax) * 100, item.count > 0 ? 2 : 0) : 0
  const label = `${item.club_name}: ${item.count} active gatekeeper${item.count === 1 ? '' : 's'}`
  return (
    <div className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={label}>
      <span className="mb-1 text-[11px] font-semibold tabular-nums text-hmm-ink-2">{item.count}</span>
      <div
        className="hmm-grow w-full max-w-[44px] rounded-t-md bg-hmm-amber transition-[filter] group-hover:brightness-110"
        style={{ height: `${pct}%`, '--d': `${200 + index * 50}ms` } as React.CSSProperties}
      />
    </div>
  )
}

export function BarChartWidget({ data }: { data: BarItem[] }) {
  const [showAll, setShowAll] = useState(false)
  const visible = data.slice(0, MAX_VISIBLE)
  const maxCount = Math.max(...data.map(d => d.count), 0)
  const hasMore = data.length > MAX_VISIBLE
  const average = data.length > 0 ? Math.round(data.reduce((sum, d) => sum + d.count, 0) / data.length) : 0

  // Whole-number ticks only (sheet row 51).
  const step = countTickStep(maxCount)
  const scaleMax = step * 4
  const gridLabels = [scaleMax, step * 3, step * 2, step, 0]
  const linkClass = 'flex-none rounded text-[12.5px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus'

  return (
    <>
      <article className="hmm-card hmm-rise flex h-full min-w-0 flex-col px-[22px] py-5 max-sm:p-[18px]" style={{ '--d': '300ms' } as React.CSSProperties}>
        <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-1">
          <div className="min-w-0 flex-[1_1_160px]">
            <h2 className="font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">Active gatekeepers by club</h2>
            <p className="mt-0.5 text-[12.5px] text-hmm-muted">Most first</p>
          </div>
          {hasMore ? (
            <button type="button" onClick={() => setShowAll(true)} className={linkClass}>
              View all {data.length} clubs →
            </button>
          ) : (
            <Link href="/super-admin/clubs" className={linkClass}>View clubs →</Link>
          )}
        </div>

        {data.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-hmm-muted">No active clubs yet</p>
        ) : (
          <>
            <div className="relative ml-7 flex-1" style={{ minHeight: MIN_CHART_HEIGHT }}>
              <div aria-hidden="true" className="absolute -left-7 top-0 flex h-full flex-col justify-between text-right text-[10.5px] tabular-nums text-hmm-muted">
                {gridLabels.map(v => <span key={v} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{v}</span>)}
              </div>
              {gridLabels.map(v => (
                <div
                  key={v}
                  aria-hidden="true"
                  className="absolute left-0 right-0 border-t border-hmm-line"
                  style={{ bottom: scaleMax > 0 ? `${(v / scaleMax) * 100}%` : 0 }}
                />
              ))}
              <div className="absolute inset-0 flex items-end gap-2 px-1">
                {visible.map((item, i) => <VerticalBar key={item.club_id} item={item} scaleMax={scaleMax} index={i} />)}
              </div>
            </div>
            <div className="ml-7 flex gap-2 px-1 pt-2">
              {visible.map(item => (
                <span key={item.club_id} title={item.club_name} className="min-w-0 flex-1 truncate text-center text-[11px] font-medium text-hmm-ink-2">
                  {item.club_name}
                </span>
              ))}
            </div>
            <div className="mt-auto pt-4">
              <p className="border-t border-hmm-line pt-3 text-[12.5px] text-hmm-muted">
                Average: <span className="font-semibold text-hmm-ink">{average} gatekeeper{average !== 1 ? 's' : ''}</span> per club
              </p>
            </div>
          </>
        )}
      </article>
      {showAll && (
        <ClubTableModal
          title="Active gatekeepers by club"
          rows={data}
          columns={[{ key: 'count', label: 'Active', value: r => r.count }]}
          defaultSort="count"
          onClose={() => setShowAll(false)}
        />
      )}
    </>
  )
}
