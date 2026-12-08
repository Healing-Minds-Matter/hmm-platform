'use client'

// The Permissions tabs (portal redesign, HMM-346): underline tabs with counts,
// in the look of the shared TabBar. Each tab is a link to its own address, so
// this is a navigation list with aria-current rather than an ARIA tab list.

import Link from 'next/link'
import { useSelectedLayoutSegment } from 'next/navigation'
import { activeTab, TABS, type TabCounts } from './permissions-view'

export function PermissionTabs({ counts }: { counts: Partial<TabCounts> }) {
  // The page under any open sheet (the children segment), not the sheet's own
  // address, so the underline stays put when Add exception opens over Role defaults.
  const segment = useSelectedLayoutSegment()
  const current = activeTab(segment ? `/super-admin/permissions/${segment}` : '/super-admin/permissions')
  return (
    <nav aria-label="Permissions sections" className="-mt-1 overflow-x-auto overflow-y-hidden border-b border-hmm-line">
      <ul className="m-0 flex list-none gap-1 p-0">
        {TABS.map(t => {
          const selected = t.key === current
          const count = t.key === 'exceptions' || t.key === 'groups' || t.key === 'delegations' ? counts[t.key] : undefined
          return (
            <li key={t.key} className="flex-none">
              <Link
                href={t.href}
                aria-current={selected ? 'page' : undefined}
                className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-[13.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hmm-focus ${
                  selected ? 'border-hmm-amber font-semibold text-hmm-ink' : 'border-transparent font-medium text-hmm-ink-2 hover:text-hmm-ink'
                }`}
              >
                {t.label}
                {count != null && (
                  <em className={`rounded-full px-2 py-px text-[11.5px] font-semibold not-italic tabular-nums ${selected ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-ink-2'}`}>
                    <span className="sr-only">(</span>{count}<span className="sr-only">{t.key === 'delegations' ? ' active)' : t.key === 'groups' ? ' active)' : ')'}</span>
                  </em>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
