'use client'

// "Deactivate <name>?" question for a Gatekeeper (portal redesign, Dec 2026),
// used by the list's quick-view panel. It calls the existing
// deactivateGatekeeperAction unchanged (same checks and audit log). Focus
// starts on Cancel, so Enter never deactivates by accident.

import { useState } from 'react'
import { deactivateGatekeeperAction } from '@/actions/gatekeepers'
import { SECONDARY_BTN, STATUS_BTN } from '../clubs/club-status-confirm'

export function GatekeeperDeactivateConfirm({ gatekeeper, onCancel, onDone }: {
  gatekeeper: { id: string; full_name: string }
  onCancel: () => void
  onDone: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="m-0 text-[13.5px] font-semibold text-hmm-ink">Deactivate {gatekeeper.full_name}?</p>
        <p className="m-0 mt-1 text-[12.5px] text-hmm-ink-2">They won&apos;t be able to sign in until reactivated. Their club and records are kept.</p>
        {error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-semibold text-hmm-err">{error}</p>}
      </div>
      <form
        className="flex flex-wrap justify-end gap-2"
        action={async fd => {
          setPending(true)
          setError(null)
          const result = await deactivateGatekeeperAction(null, fd)
          setPending(false)
          if (result?.error) setError(result.error)
          else onDone()
        }}
      >
        <input type="hidden" name="gatekeeper_id" value={gatekeeper.id} />
        <button type="button" autoFocus onClick={onCancel} className={SECONDARY_BTN}>Cancel</button>
        <button type="submit" disabled={pending} className={`${STATUS_BTN} border border-hmm-err/40 bg-hmm-err-soft text-hmm-err hover:border-hmm-err`}>
          {pending ? 'Saving…' : 'Yes, deactivate'}
        </button>
      </form>
    </div>
  )
}
