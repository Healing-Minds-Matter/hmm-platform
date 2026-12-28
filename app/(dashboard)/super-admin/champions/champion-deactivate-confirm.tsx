'use client'

// "Deactivate <name>?" question for a Champion (portal redesign, Dec 2026),
// shared by the list's quick-view panel and the champion page so both behave
// the same. It calls the existing deactivateChampionAction unchanged (same
// checks, audit log and delegation ending). Focus starts on Cancel, so Enter
// never deactivates by accident.

import { useState } from 'react'
import { deactivateChampionAction } from '@/actions/champions'
import { SECONDARY_BTN, STATUS_BTN } from '../clubs/club-status-confirm'

export const SOLE_CHAMPION_WARNING = 'This champion was the sole active champion in their club. The club now has no active champions.'

export function ChampionDeactivateConfirm({ champion, onCancel, onDone }: {
  champion: { id: string; full_name: string }
  onCancel: () => void
  /** After a successful deactivation; `soleChampion` when the club now has no active champion. */
  onDone: (soleChampion: boolean) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="m-0 text-[13.5px] font-semibold text-hmm-ink">Deactivate {champion.full_name}?</p>
        <p className="m-0 mt-1 text-[12.5px] text-hmm-ink-2">They won&apos;t be able to sign in until reactivated. Their club and records are kept.</p>
        {error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-semibold text-hmm-err">{error}</p>}
      </div>
      <form
        className="flex flex-wrap justify-end gap-2"
        action={async fd => {
          setPending(true)
          setError(null)
          const result = await deactivateChampionAction(null, fd)
          setPending(false)
          if (result?.error) setError(result.error)
          else onDone(!!result?.soleChampion)
        }}
      >
        <input type="hidden" name="champion_id" value={champion.id} />
        <button type="button" autoFocus onClick={onCancel} className={SECONDARY_BTN}>Cancel</button>
        <button type="submit" disabled={pending} className={`${STATUS_BTN} border border-hmm-err/40 bg-hmm-err-soft text-hmm-err hover:border-hmm-err`}>
          {pending ? 'Saving…' : 'Yes, deactivate'}
        </button>
      </form>
    </div>
  )
}
