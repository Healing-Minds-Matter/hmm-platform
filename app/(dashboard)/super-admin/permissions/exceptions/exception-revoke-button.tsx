'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { revokeIndividualExceptionAction } from '@/actions/permissions'
import { BTN_D, BTN_SM } from '../perm-ui'
import { SAVED, confirmWith, revokeMessage } from '../permissions-view'

// Revoke asks first, in the redesign's "Revoke this exception?" dialog.
export function ExceptionRevokeButton({ overrideId, userId, permission, name, label, role }: {
  overrideId: string
  userId: string
  permission: string
  name: string | null
  label: string
  role: string | null
}) {
  const [open, setOpen] = useState(false)
  const showSaved = useSavedMessage()
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${BTN_D} ${BTN_SM}`}>
        Revoke<span className="sr-only"> {label} exception for {name ?? 'this person'}</span>
      </button>
      {/* Rendered into <body>: the card around this button (.hmm-card) has a
          backdrop blur, which would trap a fixed overlay inside the card. The
          wrapper keeps the text left-aligned like every other dialog. */}
      {open && createPortal(
        <div className="text-left">
        <ConfirmDialog
          title="Revoke this exception?"
          confirmLabel="Yes, revoke"
          pendingLabel="Revoking…"
          tone="danger"
          onConfirm={confirmWith(revokeIndividualExceptionAction, { override_id: overrideId, user_id: userId, permission }, () => showSaved(SAVED.exceptionRevoked))}
          onClose={() => setOpen(false)}
        >
          <p className="m-0 mb-1 font-semibold text-hmm-ink">{name ?? 'A removed user'} · {label}</p>
          <p className="m-0">{revokeMessage(name, label, role)}</p>
        </ConfirmDialog>
        </div>,
        document.body,
      )}
    </>
  )
}
