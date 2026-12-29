'use client'

import { useState } from 'react'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { archiveGroupAction } from '@/actions/permissions'
import { BTN_D } from '../../perm-ui'
import { ARCHIVE_GROUP_MESSAGE, PERMISSIONS_PATH, SAVED, confirmWith } from '../../permissions-view'

export function GroupArchiveButton({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [open, setOpen] = useState(false)
  const showSaved = useSavedMessage()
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
          onConfirm={confirmWith(archiveGroupAction, { group_id: groupId }, () => showSaved(SAVED.groupArchived), `${PERMISSIONS_PATH}/groups`)}
          onClose={() => setOpen(false)}
        >
          {ARCHIVE_GROUP_MESSAGE}
        </ConfirmDialog>
      )}
    </>
  )
}
