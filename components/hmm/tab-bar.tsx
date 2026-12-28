'use client'

// Tab bar with counts for the redesigned pages (portal redesign, Dec 2026,
// HMM-467), same look as the club page's Roster / Events tabs. A real ARIA
// tab list: only the chosen tab is in the Tab order, Arrow keys / Home / End
// move between tabs and choose them. Put the tab's content in <TabPanel>.
//
//   const [tab, setTab] = useState('upcoming')
//   <TabBar label="Event lists" idBase="events" tabs={[{ id: 'upcoming', label: 'Upcoming', count: 4 }, …]} value={tab} onChange={setTab} />
//   <TabPanel idBase="events" value={tab}>…</TabPanel>

import { useRef, type KeyboardEvent, type ReactNode } from 'react'

export type TabItem = { id: string; label: string; count?: number }

/** Which tab a key press moves to, or null if the key isn't a tab key. Wraps at both ends. */
export function nextTabIndex(key: string, current: number, total: number): number | null {
  if (total <= 0) return null
  switch (key) {
    case 'ArrowRight': return (current + 1) % total
    case 'ArrowLeft': return (current - 1 + total) % total
    case 'Home': return 0
    case 'End': return total - 1
    default: return null
  }
}

const tabId = (idBase: string, id: string) => `${idBase}-tab-${id}`
const panelId = (idBase: string) => `${idBase}-tabpanel`

export function TabBar({ label, idBase, tabs, value, onChange }: {
  /** What the tabs choose between, for screen readers, e.g. "Event lists". */
  label: string
  /** Unique on the page; links the tabs to their TabPanel. */
  idBase: string
  tabs: TabItem[]
  value: string
  onChange: (id: string) => void
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKey(e: KeyboardEvent, i: number) {
    const next = nextTabIndex(e.key, i, tabs.length)
    if (next === null) return
    e.preventDefault()
    refs.current[next]?.focus()
    if (tabs[next].id !== value) onChange(tabs[next].id)
  }

  return (
    // Scrolls sideways on phones rather than wrapping, so the underline stays on one line.
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-hmm-line px-[18px] pt-2 max-sm:px-3">
      {tabs.map((t, i) => {
        const selected = t.id === value
        return (
          <button
            key={t.id}
            ref={el => { refs.current[i] = el }}
            id={tabId(idBase, t.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(idBase)}
            tabIndex={selected ? 0 : -1}
            onClick={() => !selected && onChange(t.id)}
            onKeyDown={e => onKey(e, i)}
            className={`-mb-px inline-flex flex-none items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-[13.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hmm-focus ${
              selected ? 'border-hmm-amber font-semibold text-hmm-ink' : 'border-transparent font-medium text-hmm-ink-2 hover:text-hmm-ink'
            }`}
          >
            {t.label}
            {t.count != null && (
              <em className={`rounded-full px-2 py-px text-[11.5px] font-semibold not-italic tabular-nums ${selected ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-ink-2'}`}>
                {t.count}
              </em>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({ idBase, value, children }: { idBase: string; value: string; children: ReactNode }) {
  return (
    <div id={panelId(idBase)} role="tabpanel" aria-labelledby={tabId(idBase, value)} className="min-w-0">
      {children}
    </div>
  )
}
