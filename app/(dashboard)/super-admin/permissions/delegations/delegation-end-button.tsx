'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { endDelegationAction } from '@/actions/permissions'
import { BTN_S, BTN_SM } from '../perm-ui'
import { confirmWith, endEarlyMessage } from '../permissions-view'

// "End early" asks first (the design ended it on one click).
export function DelegationEndButton({ delegationId, delegator, delegate }: { delegationId: string; delegator: string | null; delegate: string | null }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${BTN_S} ${BTN_SM}`}>
        End early<span className="sr-only"> the delegation from {delegator ?? 'this person'} to {delegate ?? 'this person'}</span>
      </button>
      {/* Rendered into <body>: the card around this button (.hmm-card) has a
          backdrop blur, which would trap a fixed overlay inside the card. The
          wrapper keeps the text left-aligned like every other dialog. */}
      {open && createPortal(
        <div className="text-left">
        <ConfirmDialog
          title="End this delegation now?"
          confirmLabel="Yes, end it"
          pendingLabel="Ending…"
          tone="danger"
          onConfirm={confirmWith(endDelegationAction, { delegation_id: delegationId })}
          onClose={() => setOpen(false)}
        >
          <p className="m-0 mb-1 font-semibold text-hmm-ink">{delegator ?? '—'} → {delegate ?? '—'}</p>
          <p className="m-0">{endEarlyMessage(delegator, delegate)}</p>
        </ConfirmDialog>
        </div>,
        document.body,
      )}
    </>
  )
}
