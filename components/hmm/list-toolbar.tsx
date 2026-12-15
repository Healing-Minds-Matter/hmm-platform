'use client'

// List toolbar for the redesigned pages (portal redesign, Dec 2026, HMM-467):
// a search box plus whatever filters the page needs (ListDropdown,
// SegmentedFilter), and the row of filter chips under it. Same look as the
// Clubs, Champions and Gatekeepers toolbars.
//
//   <ListToolbar searchLabel="Search events" placeholder="Search by title or venue" query={q} onSearch={q => navigate(…)}>
//     <SegmentedFilter label="When" options={[…]} value={when} onChange={…} />
//     <ListDropdown … />
//   </ListToolbar>
//   <FilterChips chips={[{ key: 'type', label: 'Training', onRemove: … }]} onClearAll={…} />
//
// Typing waits 300 ms before calling onSearch, so a list held in the URL
// doesn't reload on every key.

import { useEffect, useRef, type ReactNode } from 'react'
import { HI, Icon } from './ui'

export const SEARCH_DELAY_MS = 300

export function ListToolbar({ searchLabel, placeholder, query, onSearch, children }: {
  /** The search box's label for screen readers, e.g. "Search events". */
  searchLabel: string
  placeholder?: string
  /** The search in use now (e.g. from the URL). */
  query: string
  /** Called with the trimmed text once typing pauses. */
  onSearch: (q: string) => void
  /** Filters and sort, shown after the search box. */
  children?: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const onSearchRef = useRef(onSearch)
  useEffect(() => { onSearchRef.current = onSearch }, [onSearch])

  // A chip or "Clear all" can change the search from outside; show it, unless
  // the user is typing in the box.
  useEffect(() => {
    const el = input.current
    if (el && document.activeElement !== el && el.value !== query) el.value = query
  }, [query])
  useEffect(() => () => clearTimeout(timer.current), [])

  function onChange(value: string) {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => onSearchRef.current(value.trim()), SEARCH_DELAY_MS)
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-hmm-line px-[18px] py-4 max-sm:px-4 max-sm:[&>:not(label)]:flex-[1_1_calc(50%-5px)]">
      <label className="flex h-[38px] min-w-0 flex-[1_1_260px] items-center gap-2 rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-3 text-hmm-muted focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-hmm-focus">
        <Icon className="h-4 w-4 flex-none">{HI.search}</Icon>
        <span className="sr-only">{searchLabel}</span>
        <input
          ref={input}
          type="search"
          defaultValue={query}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none"
        />
      </label>
      {children}
    </div>
  )
}

/** A small "All / Active / Paused" style switch. */
export function SegmentedFilter<T extends string>({ label, options, value, onChange }: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]">
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => o.value !== value && onChange(o.value)}
          className={`flex-1 whitespace-nowrap rounded-[7px] px-2.5 py-[5px] text-[12.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${
            o.value === value ? 'bg-hmm-glass-strong font-semibold text-hmm-ink shadow-[var(--hmm-shadow)]' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export type FilterChip = { key: string; label: string; onRemove: () => void }

/** The filters in use, each removable, plus "Clear all". Shows nothing when no filter is in use. */
export function FilterChips({ chips, onClearAll }: { chips: FilterChip[]; onClearAll?: () => void }) {
  if (chips.length === 0) return null
  return (
    <div role="group" aria-label="Filters in use" className="flex flex-wrap items-center gap-2 px-[18px] pt-3 max-sm:px-4">
      {chips.map(c => (
        <button
          key={c.key}
          type="button"
          onClick={c.onRemove}
          aria-label={`Remove filter ${c.label}`}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-hmm-amber-tint px-2.5 py-1 text-[12.5px] font-semibold text-hmm-amber-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
        >
          <span className="truncate">{c.label}</span><span aria-hidden="true" className="text-[14px] leading-none">×</span>
        </button>
      ))}
      {onClearAll && (
        <button type="button" onClick={onClearAll} className="rounded text-[12.5px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
          Clear all
        </button>
      )}
    </div>
  )
}
