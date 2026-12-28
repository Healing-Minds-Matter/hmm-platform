'use client'

// Gatekeepers list toolbar (portal redesign, Dec 2026): search, status, Club,
// Champion, Certification and Certification status. Every choice lives in the
// URL (lib/gatekeeper-list.ts), so the server page filters and a link or
// refresh keeps the view.

import { useEffect, useRef } from 'react'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { usePendingNav } from '@/components/hmm/pending-nav'
import { LIST_STATUSES } from '@/lib/cert-summary'
import { GATEKEEPER_STATUSES, gatekeeperListHref, type GatekeeperListParams } from '@/lib/gatekeeper-list'

const CLUB = <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />
const PERSON = <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>
const SHIELD = <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>
const CAL_CHECK = <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4" /><path d="m9 15 2 2 4-4" /></>

export function GatekeeperToolbar({ params, clubs, champions, types }: {
  params: GatekeeperListParams
  /** Active clubs, A–Z. */
  clubs: { id: string; name: string }[]
  /** Active Champions, A–Z. */
  champions: { id: string; full_name: string }[]
  types: { id: string; name: string }[]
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

  const go = (change: Partial<GatekeeperListParams>) => navigate(gatekeeperListHref(params, change))

  function onSearch(value: string) {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => navigate(gatekeeperListHref(params, { q: value.trim() }), { replace: true }), 300)
  }

  const half = 'max-sm:flex-[1_1_calc(50%-5px)]'

  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-hmm-line px-[18px] py-4 max-sm:px-4">
      <label className="flex h-[38px] min-w-0 flex-[1_1_300px] items-center gap-2 rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-3 text-hmm-muted focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-hmm-focus">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="h-4 w-4 flex-none"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="sr-only">Search gatekeepers</span>
        <input
          ref={search}
          type="search"
          defaultValue={params.q}
          onChange={e => onSearch(e.target.value)}
          placeholder="Search by name, email, phone or ID"
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none"
        />
      </label>

      <div role="group" aria-label="Status" className="inline-flex max-w-full flex-wrap gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]">
        {GATEKEEPER_STATUSES.map(s => (
          <button
            key={s.value || 'all'}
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
        label="Club"
        icon={CLUB}
        heading
        highlight={!!params.club}
        value={params.club}
        options={[{ value: '', label: 'All clubs', separator: true }, ...clubs.map(c => ({ value: c.id, label: c.name }))]}
        onChange={v => go({ club: v })}
        className={half}
      />
      <ListDropdown
        label="Champion"
        icon={PERSON}
        heading
        highlight={!!params.champion}
        value={params.champion}
        options={[{ value: '', label: 'All champions', separator: true }, ...champions.map(c => ({ value: c.id, label: c.full_name }))]}
        onChange={v => go({ champion: v })}
        className={half}
      />
      <ListDropdown
        label="Certification"
        icon={SHIELD}
        highlight={!!params.cert}
        value={params.cert}
        options={[
          { value: '', label: 'Any certification', separator: true },
          ...types.map(t => ({ value: t.id, label: t.name })),
          { value: 'none', label: 'No certifications' },
        ]}
        onChange={v => go({ cert: v })}
        className={half}
      />
      {/* "No certifications" has no status to filter by. */}
      {params.cert !== 'none' && (
        <ListDropdown
          label="Certification status"
          icon={CAL_CHECK}
          highlight={!!params.cstatus}
          value={params.cstatus}
          options={[{ value: '', label: 'Any status', separator: true }, ...LIST_STATUSES.map(s => ({ value: s.id, label: s.label }))]}
          onChange={v => go({ cstatus: v })}
          className={half}
        />
      )}
    </div>
  )
}
