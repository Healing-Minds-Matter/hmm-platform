'use client'

// Story 2.1 #3: new Gatekeepers added per active club, for This month (default),
// Last month or This quarter, independent of the other widgets, with the real
// change against the period before. Portal redesign (Nov 2026) look: a ring
// chart of the top clubs plus "Other clubs", and a one-line insight.

import { useState, useTransition } from 'react'
import type { BarItem, OnboardingFilter } from '@/actions/dashboard'
import { getOnboardingProgress } from '@/actions/dashboard'
import { ClubTableModal } from '@/components/dashboard/club-table-modal'
import { LoadError } from '@/components/load-error'

const MAX_LEGEND = 4

const FILTERS: { id: OnboardingFilter; label: string }[] = [
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'this_quarter', label: 'Quarter' },
]

const COMPARED_WITH: Record<OnboardingFilter, string> = {
  this_month: 'last month',
  last_month: 'the month before',
  this_quarter: 'last quarter',
}

// Series colours (globals.css); "Other clubs" uses the neutral one.
const SEGMENT_COLORS = ['var(--hmm-chart-1)', 'var(--hmm-chart-2)', 'var(--hmm-chart-3)', 'var(--hmm-chart-4)']
const OTHER_COLOR = 'var(--hmm-chart-none)'

const R = 62
const CIRCUMFERENCE = 2 * Math.PI * R

export function OnboardingWidget({
  initialData,
  initialMomChangePct,
}: {
  /** null when it couldn't be read (HMM-631); so is a later period. */
  initialData: BarItem[] | null
  initialMomChangePct: number | null
}) {
  const [filter, setFilter] = useState<OnboardingFilter>('this_month')
  const [data, setData] = useState(initialData)
  const [momChangePct, setMomChangePct] = useState(initialMomChangePct)
  const [isPending, startTransition] = useTransition()
  const [showAll, setShowAll] = useState(false)

  const handleFilter = (next: OnboardingFilter) => {
    if (next === filter) return
    setFilter(next)
    startTransition(async () => {
      const fresh = await getOnboardingProgress(next)
      setData(fresh?.items ?? null)
      setMomChangePct(fresh?.momChangePct ?? null)
    })
  }

  // Clubs with any new Gatekeepers this period, most first. A club with none
  // adds nothing to a share chart, so it only appears in the View all table.
  const withOnboarding = [...(data ?? [])].filter(d => d.count > 0).sort((a, b) => b.count - a.count)
  const total = withOnboarding.reduce((sum, d) => sum + d.count, 0)
  const otherCount = withOnboarding.slice(MAX_LEGEND).reduce((sum, d) => sum + d.count, 0)
  const segments = [
    ...withOnboarding.slice(0, MAX_LEGEND).map((item, i) => ({ label: item.club_name, count: item.count, color: SEGMENT_COLORS[i] })),
    ...(otherCount > 0 ? [{ label: 'Other clubs', count: otherCount, color: OTHER_COLOR }] : []),
  ]
  let offset = 0
  const arcs = segments.map(seg => {
    const len = total > 0 ? (seg.count / total) * CIRCUMFERENCE : 0
    const arc = { ...seg, dash: `${Math.max(len - (segments.length > 1 ? 3 : 0), 0)} ${CIRCUMFERENCE}`, offset: -offset }
    offset += len
    return arc
  })
  const top = withOnboarding[0]
  const topShare = top && total > 0 ? Math.round((top.count / total) * 100) : 0
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0)

  return (
    <>
      <article className="hmm-card hmm-rise flex h-full min-w-0 flex-col px-[22px] py-5 max-sm:p-[18px]" style={{ '--d': '600ms' } as React.CSSProperties}>
        <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2">
          <div className="min-w-0 flex-[1_1_160px]">
            <h2 className="font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">Onboarding by club</h2>
            <p className="mt-0.5 text-[12.5px] text-hmm-muted">New gatekeepers added</p>
          </div>
          <div role="group" aria-label="Onboarding period" className="inline-flex max-w-full flex-wrap gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]">
            {FILTERS.map(f => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => handleFilter(f.id)}
                disabled={isPending}
                className={`whitespace-nowrap rounded-[7px] px-2.5 py-[5px] text-[12.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus disabled:cursor-progress ${
                  filter === f.id ? 'bg-hmm-glass-strong font-semibold text-hmm-ink shadow-hmm' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className={`flex flex-1 flex-col transition-opacity ${isPending ? 'opacity-50' : ''}`} aria-live="polite">
          {!data ? (
            <LoadError className="flex-1 justify-center py-8" />
          ) : total === 0 ? (
            <p className="flex flex-1 items-center justify-center py-8 text-center text-[13px] text-hmm-muted">No new gatekeepers in this period</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-[22px]">
                <div className="relative h-[156px] w-[156px] flex-none">
                  <svg viewBox="0 0 156 156" role="img" aria-label={`${total} new gatekeepers`} className="h-full w-full -rotate-90">
                    <circle cx="78" cy="78" r={R} fill="none" strokeWidth="18" className="stroke-hmm-subtle" />
                    {arcs.map(a => (
                      <circle key={a.label} cx="78" cy="78" r={R} fill="none" strokeWidth="18" stroke={a.color} strokeDasharray={a.dash} strokeDashoffset={a.offset} />
                    ))}
                  </svg>
                  <div className="absolute inset-0 grid place-content-center text-center">
                    <b className="font-[family-name:var(--font-jakarta)] text-[30px] font-extrabold leading-none text-hmm-ink tabular-nums">{total}</b>
                    <span className="mt-1 text-[11.5px] text-hmm-muted">onboarded</span>
                  </div>
                </div>
                <ul className="flex min-w-[160px] max-w-[420px] flex-1 flex-col gap-[9px]">
                  {segments.map(seg => (
                    <li key={seg.label} className="flex items-center gap-2 text-[13px] text-hmm-ink">
                      <i aria-hidden="true" className="h-[9px] w-[9px] flex-none rounded-[3px]" style={{ background: seg.color }} />
                      <span className="min-w-0 truncate">{seg.label}</span>
                      <span className="ml-auto font-semibold tabular-nums">{seg.count}</span>
                      <span className="w-[38px] text-right tabular-nums text-hmm-muted">{pct(seg.count)}%</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-hmm-amber-tint px-3.5 py-3 text-[13px] text-hmm-ink">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-px h-[18px] w-[18px] flex-none text-hmm-amber-ink">
                  <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
                </svg>
                <span>
                  {top.club_name} added {topShare}% of new gatekeepers.
                  {momChangePct !== null && (
                    <> <b className="font-semibold">{Math.abs(momChangePct)}% {momChangePct >= 0 ? 'more' : 'fewer'}</b> than {COMPARED_WITH[filter]}.</>
                  )}
                </span>
              </div>
            </>
          )}
        </div>

        {data && data.length > 10 && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="mt-3.5 self-start rounded text-[12.5px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
          >
            View all {data.length} clubs →
          </button>
        )}
      </article>
      {showAll && data && (
        <ClubTableModal
          title="New gatekeepers by club"
          heading="Club Onboarding Progress — All Clubs"
          rows={data}
          columns={[{ key: 'count', label: 'New', value: r => r.count }]}
          defaultSort="count"
          onClose={() => setShowAll(false)}
        />
      )}
    </>
  )
}
