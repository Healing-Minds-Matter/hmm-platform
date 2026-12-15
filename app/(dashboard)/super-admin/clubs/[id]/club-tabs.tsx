'use client'

// Club page (and champion page) "Gatekeepers" / "Events" tabs (portal redesign, Dec 2026): the tab
// list, the search box and the event type filter. Every choice lives in the
// URL (tab, gkQ, evQ, evType, page: the params this page has always used), so
// the server page filters; pending-nav dims the table while it updates.

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { ListDropdown, type DropdownOption } from '@/components/hmm/list-dropdown'
import { PendingArea, PendingNavProvider, usePendingNav } from '@/components/hmm/pending-nav'
import { listPageHref, type ClubPageParams, type ClubTab } from '@/lib/club-page'

const CAL = <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>

export function ClubTabs(props: {
  /** The page the tabs sit on (club page or champion page). */
  basePath: string
  params: ClubPageParams
  rosterCount: number
  eventCount: number
  typeOptions: DropdownOption[]
  children: ReactNode
}) {
  return (
    <PendingNavProvider>
      <TabsInner {...props} />
    </PendingNavProvider>
  )
}

function TabsInner({ basePath, params, rosterCount, eventCount, typeOptions, children }: Parameters<typeof ClubTabs>[0]) {
  const { navigate } = usePendingNav()
  const tabs: { id: ClubTab; label: string; count: number }[] = [
    { id: 'roster', label: 'Gatekeepers', count: rosterCount },
    { id: 'events', label: 'Events', count: eventCount },
  ]
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const search = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const q = params.tab === 'roster' ? params.gkQ : params.evQ

  // Keep the box in step with the URL (tab switch, Back), unless the user is typing.
  useEffect(() => {
    const el = search.current
    if (el && document.activeElement !== el && el.value !== q) el.value = q
  }, [q])
  useEffect(() => () => clearTimeout(timer.current), [])

  // Switching tab starts that tab fresh, as before the redesign.
  const goTab = (tab: ClubTab) => tab !== params.tab && navigate(listPageHref(basePath, params, { tab, gkQ: '', evQ: '', evType: '' }))

  function onKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = -1
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    if (next < 0) return
    e.preventDefault()
    refs.current[next]?.focus()
    goTab(tabs[next].id)
  }

  function onSearch(value: string) {
    clearTimeout(timer.current)
    const change = params.tab === 'roster' ? { gkQ: value.trim() } : { evQ: value.trim() }
    timer.current = setTimeout(() => navigate(listPageHref(basePath, params, change), { replace: true }), 300)
  }

  return (
    <>
      <div role="tablist" aria-label="Club lists" className="flex gap-1 border-b border-hmm-line px-[18px] pt-2 max-sm:px-3">
        {tabs.map((t, i) => {
          const selected = params.tab === t.id
          return (
            <button
              key={t.id}
              ref={el => { refs.current[i] = el }}
              id={`club-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="club-tabpanel"
              tabIndex={selected ? 0 : -1}
              onClick={() => goTab(t.id)}
              onKeyDown={e => onKey(e, i)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-3 text-[13.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${
                selected ? 'border-hmm-amber font-semibold text-hmm-ink' : 'border-transparent font-medium text-hmm-ink-2 hover:text-hmm-ink'
              }`}
            >
              {t.label}
              <em className={`rounded-full px-2 py-px text-[11.5px] font-semibold not-italic tabular-nums ${selected ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-muted'}`}>{t.count}</em>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 px-[18px] py-4 max-sm:px-4">
        <label className="flex h-[38px] min-w-0 flex-[1_1_260px] items-center gap-2 rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-3 text-hmm-muted focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-hmm-focus">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="h-4 w-4 flex-none"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <span className="sr-only">{params.tab === 'roster' ? 'Search gatekeepers' : 'Search events'}</span>
          <input
            key={params.tab}
            ref={search}
            type="search"
            defaultValue={q}
            onChange={e => onSearch(e.target.value)}
            placeholder={params.tab === 'roster' ? 'Search gatekeepers by name or email' : 'Search events by title or venue'}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none"
          />
        </label>
        {params.tab === 'events' && (
          <ListDropdown
            label="Event type"
            icon={CAL}
            highlight={!!params.evType}
            value={params.evType}
            options={typeOptions}
            onChange={v => navigate(listPageHref(basePath, params, { evType: v }))}
            className="max-sm:flex-1"
          />
        )}
      </div>

      <div id="club-tabpanel" role="tabpanel" aria-labelledby={`club-tab-${params.tab}`} className="min-w-0">
        <PendingArea label={params.tab === 'roster' ? 'Updating the gatekeepers…' : 'Updating the events…'}>{children}</PendingArea>
      </div>
    </>
  )
}
