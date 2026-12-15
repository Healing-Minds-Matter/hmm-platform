'use client'

// Clubs list toolbar (portal redesign, Dec 2026): search, All/Active/Paused,
// District and Sort. Every choice lives in the URL (lib/club-list.ts), so the
// server page filters and a link or refresh keeps the view.

import { useEffect, useRef } from 'react'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { usePendingNav } from '@/components/hmm/pending-nav'
import { CLUB_SORTS, clubListHref, type ClubListParams, type ClubStatus, type ClubView, type DistrictOption } from '@/lib/club-list'

const STATUSES: { value: ClubStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
]
const PIN = <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>
const SORT = <path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" />
const VIEWS: { value: ClubView; label: string; icon: React.ReactNode }[] = [
  { value: 'table', label: 'Table view', icon: <path d="M4 6h16M4 12h16M4 18h16" /> },
  { value: 'cards', label: 'Card view', icon: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></> },
]

export function ClubToolbar({ params, districts, clubCount }: {
  params: ClubListParams
  districts: DistrictOption[]
  /** Every club, for the "All districts" count. */
  clubCount: number
}) {
  const { navigate } = usePendingNav()
  const search = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // A chip or "Clear filters" can change the search from outside; show it,
  // unless the user is typing in the box.
  useEffect(() => {
    const el = search.current
    if (el && document.activeElement !== el && el.value !== params.q) el.value = params.q
  }, [params.q])
  useEffect(() => () => clearTimeout(timer.current), [])

  const go = (change: Partial<ClubListParams>) => navigate(clubListHref(params, change))

  function onSearch(value: string) {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => navigate(clubListHref(params, { q: value.trim() }), { replace: true }), 300)
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-hmm-line px-[18px] py-4 max-sm:px-4">
      <label className="flex h-[38px] min-w-0 flex-[1_1_260px] items-center gap-2 rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-3 text-hmm-muted focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-hmm-focus">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="h-4 w-4 flex-none"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="sr-only">Search clubs</span>
        <input
          ref={search}
          type="search"
          defaultValue={params.q}
          onChange={e => onSearch(e.target.value)}
          placeholder="Search by club name, code or town"
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none"
        />
      </label>

      <div role="group" aria-label="Status" className="inline-flex gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]">
        {STATUSES.map(s => (
          <button
            key={s.value}
            type="button"
            aria-pressed={params.status === s.value}
            onClick={() => params.status !== s.value && go({ status: s.value })}
            className={`whitespace-nowrap rounded-[7px] px-2.5 py-[5px] text-[12.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${
              params.status === s.value ? 'bg-hmm-glass-strong font-semibold text-hmm-ink shadow-[var(--hmm-shadow)]' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <ListDropdown
        label="District"
        icon={PIN}
        heading
        highlight={!!params.district}
        value={params.district}
        options={[{ value: '', label: 'All districts', count: clubCount, separator: true }, ...districts]}
        onChange={v => go({ district: v })}
        className="max-sm:flex-[1_1_calc(50%-5px)]"
      />
      <ListDropdown
        label="Sort"
        icon={SORT}
        value={params.sort}
        options={CLUB_SORTS}
        onChange={v => go({ sort: v as ClubListParams['sort'] })}
        className="max-sm:flex-[1_1_calc(50%-5px)]"
      />

      <div role="group" aria-label="View" className="inline-flex gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]">
        {VIEWS.map(v => (
          <button
            key={v.value}
            type="button"
            aria-pressed={params.view === v.value}
            aria-label={v.label}
            title={v.label}
            onClick={() => params.view !== v.value && go({ view: v.value, page: params.page })}
            className={`grid h-[30px] w-[34px] place-items-center rounded-[7px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${
              params.view === v.value ? 'bg-hmm-glass-strong text-hmm-ink shadow-[var(--hmm-shadow)]' : 'text-hmm-muted hover:text-hmm-ink'
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">{v.icon}</svg>
          </button>
        ))}
      </div>
    </div>
  )
}
