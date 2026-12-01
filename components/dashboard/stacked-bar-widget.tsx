'use client'

// Story 2.1 #4: each active club's Gatekeepers split into active and inactive,
// with a legend, the numbers on hover, and a View all table when there are
// more clubs than fit. Portal redesign (Nov 2026) look.

import { useState } from 'react'
import type { StackedItem } from '@/actions/dashboard'
import { ClubTableModal } from '@/components/dashboard/club-table-modal'

const MAX_VISIBLE = 10

function ActivityRow({ item }: { item: StackedItem }) {
  const total = item.active + item.inactive
  const activePct = total > 0 ? Math.round((item.active / total) * 100) : 0
  const activeBarPct = total > 0 ? (item.active / total) * 100 : 0

  return (
    <li
      title={`${item.club_name}: ${item.active} active, ${item.inactive} inactive (${total} total)`}
      className="flex flex-col gap-1.5 rounded-[14px] border border-hmm-line bg-hmm-inset p-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] font-semibold text-hmm-ink">{item.club_name}</span>
        <span className="flex-none text-[12px] font-semibold tabular-nums text-hmm-ink-2">{total > 0 ? `${activePct}% active` : 'No gatekeepers'}</span>
      </div>
      <div aria-hidden="true" className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-hmm-subtle">
        {total > 0 && (
          <>
            <span className="h-full bg-hmm-amber" style={{ width: `${activeBarPct}%` }} />
            <span className="h-full flex-1 bg-hmm-chart-none" />
          </>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
        <span className="font-semibold text-hmm-amber-ink">{item.active} active</span>
        <span className="text-hmm-muted">{item.inactive} inactive · {total} total</span>
      </div>
    </li>
  )
}

export function StackedBarWidget({ data }: { data: StackedItem[] }) {
  const [showAll, setShowAll] = useState(false)
  const visible = data.slice(0, MAX_VISIBLE)
  const hasMore = data.length > MAX_VISIBLE

  return (
    <>
      <article className="hmm-card hmm-rise flex h-full min-w-0 flex-col px-[22px] py-5 max-sm:p-[18px]" style={{ '--d': '360ms' } as React.CSSProperties}>
        <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2">
          <div className="min-w-0 flex-[1_1_160px]">
            <h2 className="font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">Gatekeeper activity by club</h2>
            <p className="mt-0.5 text-[12.5px] text-hmm-muted">Active and inactive gatekeepers in each club</p>
          </div>
          <p className="flex flex-none items-center gap-3 text-[12px] text-hmm-ink-2">
            <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="inline-block h-2 w-2 rounded-[2px] bg-hmm-amber" />Active</span>
            <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="inline-block h-2 w-2 rounded-[2px] bg-hmm-chart-none" />Inactive</span>
          </p>
        </div>
        {data.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-hmm-muted">No active clubs yet</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {visible.map(item => <ActivityRow key={item.club_id} item={item} />)}
          </ul>
        )}
        {hasMore && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="mt-4 self-start rounded text-[12.5px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus"
          >
            View all {data.length} clubs →
          </button>
        )}
      </article>
      {showAll && (
        <ClubTableModal
          title="Gatekeeper activity by club"
          rows={data}
          columns={[
            { key: 'active', label: 'Active', value: r => r.active, tone: 'text-hmm-amber-ink' },
            { key: 'inactive', label: 'Inactive', value: r => r.inactive },
            { key: 'total', label: 'Total', value: r => r.active + r.inactive, tone: 'text-hmm-ink' },
          ]}
          defaultSort="total"
          onClose={() => setShowAll(false)}
        />
      )}
    </>
  )
}
