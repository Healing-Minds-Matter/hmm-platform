'use client'

import { useState } from 'react'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { archiveGroupAction } from '@/actions/permissions'
import { BTN_D } from '../../perm-ui'
import { ARCHIVE_GROUP_MESSAGE, confirmWith } from '../../permissions-view'

export function GroupArchiveButton({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={BTN_D}>Archive group</button>
      {open && (
        <ConfirmDialog
          title={`Archive “${groupName}”?`}
          confirmLabel="Yes, archive"
          pendingLabel="Archiving…"
          tone="danger"
          // On success the server goes back to the Groups tab.
          onConfirm={confirmWith(archiveGroupAction, { group_id: groupId })}
          onClose={() => setOpen(false)}
        >
          {ARCHIVE_GROUP_MESSAGE}
        </ConfirmDialog>
      )}
    </>
  )
}
