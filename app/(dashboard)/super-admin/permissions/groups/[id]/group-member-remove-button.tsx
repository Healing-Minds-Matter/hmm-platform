'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { removeGroupMemberAction } from '@/actions/permissions'
import { BTN_D, BTN_SM } from '../../perm-ui'
import { SAVED, confirmWith, removeMemberMessage } from '../../permissions-view'

export function GroupMemberRemoveButton({ groupId, groupName, userId, name }: { groupId: string; groupName: string; userId: string; name: string | null }) {
  const [open, setOpen] = useState(false)
  const showSaved = useSavedMessage()
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${BTN_D} ${BTN_SM}`}>
        Remove<span className="sr-only"> {name ?? 'this person'} from the group</span>
      </button>
      {/* Rendered into <body>: the card around this button (.hmm-card) has a
          backdrop blur, which would trap a fixed overlay inside the card. The
          wrapper keeps the text left-aligned like every other dialog. */}
      {open && createPortal(
        <div className="text-left">
        <ConfirmDialog
          title="Remove from this group?"
          confirmLabel="Yes, remove"
          pendingLabel="Removing…"
          tone="danger"
          onConfirm={confirmWith(removeGroupMemberAction, { group_id: groupId, user_id: userId }, () => showSaved(SAVED.memberRemoved))}
          onClose={() => setOpen(false)}
        >
          {removeMemberMessage(name, groupName)}
        </ConfirmDialog>
        </div>,
        document.body,
      )}
    </>
  )
}
