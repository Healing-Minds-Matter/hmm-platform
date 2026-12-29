'use client'

import { useActionState } from 'react'
import { keepDeactivatedAction, type KeepDeactivatedState } from '@/actions/keep-deactivated'

// The note on an inactive Champion's or Gatekeeper's page. Someone paused
// with their club can be kept off when the club restarts (W4).
export function DeactivationNote({ personId, reason, icon }: {
  personId: string
  reason: string | null
  icon: React.ReactNode
}) {
  const [state, action, pending] = useActionState<KeepDeactivatedState, FormData>(keepDeactivatedAction, {})
  const withClub = reason === 'club_deactivated' && !state.done
  return (
    <div role="note" className="hmm-rise flex flex-wrap items-start gap-2.5 rounded-xl border border-hmm-warn/40 bg-hmm-warn-soft px-4 py-3 text-[13px] text-hmm-ink">
      {icon}
      <span className="min-w-0 flex-1">
        {withClub
          ? 'Deactivated when their club was paused. They’ll be active again when the club restarts.'
          : state.done
            ? 'Kept deactivated. They’ll stay off when the club restarts.'
            : 'Manually deactivated'}
        {state.error && <span role="alert" className="mt-1 block font-semibold text-hmm-err">{state.error}</span>}
      </span>
      {withClub && (
        <form action={action}>
          <input type="hidden" name="person_id" value={personId} />
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg border border-hmm-line-strong bg-hmm-glass-strong px-3 py-1.5 text-[12.5px] font-semibold text-hmm-ink hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus disabled:opacity-60"
          >
            {pending ? 'Saving…' : 'Keep deactivated'}
          </button>
        </form>
      )}
      <span role="status" className="sr-only">{state.done ? 'Kept deactivated.' : ''}</span>
    </div>
  )
}
