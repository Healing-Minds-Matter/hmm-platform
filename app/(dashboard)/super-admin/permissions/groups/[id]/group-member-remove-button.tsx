'use client'

import { useState } from 'react'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { removeGroupMemberAction } from '@/actions/permissions'
import { BTN_D, BTN_SM } from '../../perm-ui'
import { confirmWith, removeMemberMessage } from '../../permissions-view'

export function GroupMemberRemoveButton({ groupId, groupName, userId, name }: { groupId: string; groupName: string; userId: string; name: string | null }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${BTN_D} ${BTN_SM}`}>
        Remove<span className="sr-only"> {name ?? 'this person'} from the group</span>
      </button>
      {open && (
        // The button sits in a right-aligned cell; keep the dialog text left-aligned.
        <div className="text-left">
        <ConfirmDialog
          title="Remove from this group?"
          confirmLabel="Yes, remove"
          pendingLabel="Removing…"
          tone="danger"
          onConfirm={confirmWith(removeGroupMemberAction, { group_id: groupId, user_id: userId })}
          onClose={() => setOpen(false)}
        >
          {removeMemberMessage(name, groupName)}
        </ConfirmDialog>
        </div>
      )}
    </>
  )
}
