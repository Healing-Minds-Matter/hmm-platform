'use client'

// Champion Gatekeepers toolbar (redesign step 4): search, status tabs,
// Certification and Certification status. Same filters and URL as before
// (q, status, cert, cstatus; any change goes back to page 1); the status
// dropdown became tabs and the two certification dropdowns joined the toolbar.

import { useEffect, useRef } from 'react'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { usePendingNav } from '@/components/hmm/pending-nav'
import { LIST_STATUSES } from '@/lib/cert-summary'
import { CHAMPION_GATEKEEPER_STATUSES, championGatekeepersHref, type ChampionGatekeeperParams } from '@/lib/champion/gatekeepers'
import { GATEKEEPERS_TEXT as T } from '@/lib/champion/text'

const SHIELD = <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>
const CLOCK = <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>

// certFilters: off without permission to view certifications (HMM-634); the
// status tabs and both certification dropdowns all filter by certificates.
export function GatekeeperToolbar({ params, types, certFilters = true }: { params: ChampionGatekeeperParams; types: { id: string; name: string }[]; certFilters?: boolean }) {
  const { navigate } = usePendingNav()
  const search = useRef<HTMLInputElement>(null)

  // A chip or "Clear filters" can change the search from outside; show it,
  // unless the user is typing in the box.
  useEffect(() => {
    const el = search.current
    if (el && document.activeElement !== el && el.value !== params.q) el.value = params.q
  }, [params.q])

  const go = (change: Partial<ChampionGatekeeperParams>) => navigate(championGatekeepersHref(params, change))

  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-hmm-line px-[18px] py-4 max-[761px]:p-3.5">
      <label className="flex h-[38px] min-w-0 max-w-[320px] flex-[0_1_320px] items-center gap-2 rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-3 text-hmm-muted focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-solid focus-within:outline-hmm-focus max-[761px]:max-w-none max-[761px]:flex-[1_1_100%]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="h-4 w-4 flex-none"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="sr-only">{T.searchLabel}</span>
        <input
          ref={search}
          type="search"
          defaultValue={params.q}
          // As before: the list follows each change to the search.
          onChange={e => go({ q: e.target.value })}
          placeholder={T.search}
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none"
        />
      </label>

      {certFilters && <>
      <div
        role="group"
        aria-label={T.status}
        className="ml-auto inline-flex max-w-full gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px] max-[1201px]:order-3 max-[1201px]:ml-0 max-[761px]:flex-nowrap max-[761px]:overflow-x-auto"
      >
        {CHAMPION_GATEKEEPER_STATUSES.map(s => (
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
        label={T.certification}
        icon={SHIELD}
        showLabel={false}
        highlight={!!params.cert}
        value={params.cert}
        options={[{ value: '', label: T.allCertifications }, ...types.map(t => ({ value: t.id, label: t.name })), { value: 'none', label: T.noCertifications }]}
        onChange={v => go({ cert: v })}
        className="max-[761px]:min-w-0 max-[761px]:flex-[1_1_calc(50%-5px)]"
      />
      {/* "No certifications" has no status to filter by (as before: shown, but off). */}
      <ListDropdown
        label={T.certificationStatus}
        icon={CLOCK}
        showLabel={false}
        disabled={params.cert === 'none'}
        highlight={!!params.cstatus}
        value={params.cstatus}
        options={[{ value: '', label: T.anyStatus }, ...LIST_STATUSES.map(s => ({ value: s.id, label: s.label }))]}
        onChange={v => go({ cstatus: v })}
        className="max-[761px]:min-w-0 max-[761px]:flex-[1_1_calc(50%-5px)]"
      />
      </>}
    </div>
  )
}
