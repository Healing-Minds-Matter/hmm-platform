'use client'

// Certifications → Audit history toolbar (portal redesign, Dec 2026): search
// and the Action dropdown. Both stay in the URL (?q= / ?action=), so the
// server page filters, the same as before the redesign.

import { useEffect, useRef } from 'react'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { usePendingNav } from '@/components/hmm/pending-nav'
import { AUDIT_ACTION_LABEL } from '@/lib/certification-types'

const HISTORY = <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>
const BASE = '/super-admin/certifications/audit'

function auditHref(action: string, q: string) {
  const p = new URLSearchParams()
  if (action) p.set('action', action)
  if (q) p.set('q', q)
  const s = p.toString()
  return s ? `${BASE}?${s}` : BASE
}

export function AuditToolbar({ action, q }: { action: string; q: string }) {
  const { navigate } = usePendingNav()
  const search = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Back/forward can change the search; show it unless the user is typing.
  useEffect(() => {
    const el = search.current
    if (el && document.activeElement !== el && el.value !== q) el.value = q
  }, [q])
  useEffect(() => () => clearTimeout(timer.current), [])

  function onSearch(value: string) {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => navigate(auditHref(action, value.trim()), { replace: true }), 300)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-5 pb-3.5 pt-3 max-sm:px-4">
      <label className="flex h-[38px] min-w-0 max-w-[420px] flex-[1_1_260px] items-center gap-2 rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-3 text-hmm-muted focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-hmm-focus max-sm:max-w-none">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="h-4 w-4 flex-none"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="sr-only">Search certification activity</span>
        <input
          ref={search}
          type="search"
          defaultValue={q}
          onChange={e => onSearch(e.target.value)}
          placeholder="Search by person, type or reason…"
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none"
        />
      </label>
      <ListDropdown
        label="Action"
        icon={HISTORY}
        heading
        highlight={!!action}
        value={action}
        options={[{ value: '', label: 'All actions', separator: true }, ...Object.entries(AUDIT_ACTION_LABEL).map(([value, label]) => ({ value, label }))]}
        onChange={v => navigate(auditHref(v, q))}
        className="max-sm:flex-[1_1_100%]"
      />
    </div>
  )
}
