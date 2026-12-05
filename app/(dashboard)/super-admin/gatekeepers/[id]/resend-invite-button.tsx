'use client'

import { useActionState, useRef, useState } from 'react'
import { resendGatekeeperInviteAction, type GatekeeperActionState } from '@/actions/gatekeepers'
import { SECONDARY_BTN, STATUS_BTN } from '../../clubs/club-status-confirm'

// Review Finding 2: only shown for a Gatekeeper who has never signed in.
// Emails a new single-use set-password link to their own address; earlier
// links (and any temporary password) stop working, hence the confirm step.
// Portal redesign (Dec 2026): the question opens in a small panel under the
// button, like Deactivate; Esc or Cancel closes it and returns focus.

const MAIL = <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>

export function ResendInviteButton({ gatekeeperId }: { gatekeeperId: string }) {
  const [open, setOpen] = useState(false)
  // A new key each time the panel opens, so an earlier result isn't shown again.
  const [round, setRound] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); requestAnimationFrame(() => button.current?.focus()) }

  return (
    <div className="relative max-sm:flex-1">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        onClick={() => { if (!open) setRound(r => r + 1); setOpen(o => !o) }}
        className={`w-full ${SECONDARY_BTN}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">{MAIL}</svg>
        Resend welcome email
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Resend welcome email"
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}
          className="absolute right-0 top-[calc(100%+8px)] z-30 w-[min(360px,calc(100vw-32px))] rounded-2xl border border-hmm-line bg-hmm-surface p-4 shadow-[0_18px_40px_-16px_rgba(2,12,27,.45)]"
        >
          <ResendQuestion key={round} gatekeeperId={gatekeeperId} onClose={close} />
        </div>
      )}
    </div>
  )
}

function ResendQuestion({ gatekeeperId, onClose }: { gatekeeperId: string; onClose: () => void }) {
  const [state, formAction, isPending] = useActionState<GatekeeperActionState, FormData>(resendGatekeeperInviteAction, null)

  if (state?.success) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="m-0 text-[13px] font-semibold text-hmm-ok">Sent. Earlier links no longer work.</p>
        <div className="flex justify-end">
          <button type="button" autoFocus onClick={onClose} className={SECONDARY_BTN}>Close</button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="m-0 text-[13.5px] font-semibold text-hmm-ink">Send a new set-password link?</p>
        <p className="m-0 mt-1 text-[12.5px] text-hmm-ink-2">Earlier links stop working.</p>
        {state?.error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-semibold text-hmm-err">{state.error}</p>}
      </div>
      <form action={formAction} className="flex flex-wrap justify-end gap-2">
        <input type="hidden" name="gatekeeper_id" value={gatekeeperId} />
        <button type="button" autoFocus onClick={onClose} className={SECONDARY_BTN}>Cancel</button>
        <button type="submit" disabled={isPending} className={`${STATUS_BTN} bg-hmm-amber text-hmm-on-amber hover:opacity-90`}>
          {isPending ? 'Sending…' : 'Yes, send'}
        </button>
      </form>
    </div>
  )
}
