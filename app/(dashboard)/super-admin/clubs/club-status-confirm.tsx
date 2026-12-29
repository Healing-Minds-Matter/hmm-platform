'use client'

// Pause / Reactivate confirmation for a club (portal redesign, Dec 2026),
// shared by the Clubs list's quick-view panel and the club page so both behave
// the same. It calls the existing server actions unchanged
// (deactivateClubAction / reactivateClubAction: same checks, cascade to the
// club's Champions and Gatekeepers, and audit log). Focus starts on Cancel, so
// Enter never pauses a club by accident.

import { useState, useTransition } from 'react'
import { deactivateClubAction, reactivateClubAction } from '@/actions/clubs'

export const STATUS_BTN = 'inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3.5 text-[13px] font-semibold transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus disabled:opacity-50'
export const SECONDARY_BTN = `${STATUS_BTN} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle`

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function ClubStatusConfirm({ club, champions, gatekeepers, onClose }: {
  club: { id: string; name: string; is_active: boolean }
  /** Active Champions and Gatekeepers, for the warning text. */
  champions: number
  gatekeepers: number
  /** Called on Cancel and after a successful change. */
  onClose: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const action = club.is_active ? deactivateClubAction : reactivateClubAction

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="m-0 text-[13.5px] font-semibold text-hmm-ink">{club.is_active ? `Pause ${club.name}?` : `Reactivate ${club.name}?`}</p>
        <p className="m-0 mt-1 text-[12.5px] text-hmm-ink-2">
          {club.is_active
            ? `Its ${plural(champions, 'champion')} and ${plural(gatekeepers, 'gatekeeper')} won't be able to use the portal or app until you reactivate it. All records are kept.`
            : 'Its members who were paused with the club will get access back.'}
        </p>
        {error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-semibold text-hmm-err">{error}</p>}
      </div>
      <form
        className="flex flex-wrap justify-end gap-2"
        action={fd => startTransition(async () => {
          setError(null)
          const result = await action(fd)
          if (result && 'error' in result) setError(result.error)
          else onClose()
        })}
      >
        <input type="hidden" name="club_id" value={club.id} />
        <button type="button" autoFocus onClick={onClose} className={SECONDARY_BTN}>Cancel</button>
        <button
          type="submit"
          disabled={pending}
          className={`${STATUS_BTN} ${club.is_active ? 'border border-hmm-err/40 bg-hmm-err-soft text-hmm-err hover:border-hmm-err' : 'bg-hmm-amber text-hmm-on-amber hover:opacity-90'}`}
        >
          {pending ? 'Saving…' : club.is_active ? 'Yes, pause club' : 'Yes, reactivate'}
        </button>
      </form>
    </div>
  )
}
