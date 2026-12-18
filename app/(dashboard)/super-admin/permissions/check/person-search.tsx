'use client'

// Find a Champion or Gatekeeper by name for "Check a person's access"
// (portal redesign, HMM-346). Uses the same search as before the redesign;
// choosing a person puts them in the address (?user=), so the server loads
// their access.

import { useRouter } from 'next/navigation'
import { useId, useRef, useState, useTransition } from 'react'
import { searchAssignableUsersAction, type AssignableUserMatch } from '@/actions/permissions'
import { CONTROL, HI, Icon, LABEL } from '@/components/hmm/ui'
import { Avatar } from '../perm-ui'
import { FOCUS_RING, isNextRedirect, roleName } from '../permissions-view'

export function PersonSearch({ currentId, path = '/super-admin/permissions/check' }: {
  currentId?: string
  /** Where a chosen person opens: the sheet's address, unless this is on the full page. */
  path?: string
}) {
  const router = useRouter()
  const id = useId()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<AssignableUserMatch[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [opening, startOpening] = useTransition()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Goes up on every keystroke and choice: an answer to an older search is ignored.
  const latest = useRef(0)

  function onChange(value: string) {
    const search = ++latest.current
    setQuery(value)
    setError(null)
    clearTimeout(timer.current)
    if (value.trim().length < 2) {
      setResults(null)
      return
    }
    timer.current = setTimeout(() => {
      startTransition(async () => {
        try {
          const found = await searchAssignableUsersAction(value)
          if (search === latest.current) setResults(found)
        } catch (e) {
          // A redirect (e.g. to sign in) is for Next to follow.
          if (isNextRedirect(e)) throw e
          if (search !== latest.current) return
          setResults(null)
          setError('Couldn’t reach the server. Check your connection and try again.')
        }
      })
    }, 250)
  }

  function choose(userId: string) {
    latest.current++
    clearTimeout(timer.current)
    setResults(null)
    setQuery('')
    startOpening(() => router.replace(`${path}?user=${userId}`, { scroll: false }))
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-q`} className={LABEL}>Person</label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hmm-muted">{HI.search}</Icon>
        <input
          id={`${id}-q`}
          type="search"
          value={query}
          onChange={e => onChange(e.target.value)}
          placeholder="Search Champions and Gatekeepers by name"
          autoComplete="off"
          // Ready to type when the sheet opens; once a person is shown, focus stays on the sheet.
          autoFocus={!currentId}
          aria-describedby={error ? `${id}-error ${id}-status` : `${id}-status`}
          className={`${CONTROL} h-10 pl-9 pr-3`}
        />
      </div>
      {error && <p id={`${id}-error`} role="alert" className="m-0 text-[12px] leading-4 text-hmm-err">{error}</p>}
      <p id={`${id}-status`} role="status" className="m-0 min-h-[18px] text-[12px] text-hmm-muted">
        {opening ? 'Loading their access…'
          : error ? ''
          : isPending ? 'Searching…'
          : results === null ? (query.trim().length === 1 ? 'Type at least 2 letters.' : '')
          : results.length === 0 ? `No active Champion or Gatekeeper matches “${query.trim()}”.`
          : `${results.length} ${results.length === 1 ? 'match' : 'matches'}${results.length === 5 ? ' (the first 5; type more to narrow it down)' : ''}.`}
      </p>
      {!isPending && results && results.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 rounded-2xl border border-hmm-line bg-hmm-surface p-1.5 shadow-[var(--hmm-shadow)]">
          {results.map(r => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => choose(r.id)}
                aria-current={r.id === currentId ? 'true' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-hmm-subtle ${FOCUS_RING}`}
              >
                <Avatar name={r.full_name} small />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-[13px] font-semibold text-hmm-ink">{r.full_name}</b>
                  <small className="truncate text-[12px] text-hmm-muted">{roleName(r.role)}{r.club_name ? ` · ${r.club_name}` : ''}</small>
                </span>
                <small className="flex-none text-[12px] text-hmm-muted">{r.allowed_count} of {r.total_count} allowed</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
