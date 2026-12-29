'use client'

// "Delete this announcement?" box for the Champion (redesign task 13, QA
// 22 Dec 2026): a copy of super-admin/announcements/delete-announcement-dialog.tsx
// on the shared ConfirmDialog, as in the prototype and on Super Admin. It
// replaces the inline "Delete? Yes / No" step. Same server action (a soft
// delete the database checks again) and the same messages when it doesn't go
// through; a lost connection gets its own message.

import { deleteAnnouncementAction } from '@/actions/announcements'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { AI } from './announcement-parts'

export const DELETE_OFFLINE = 'This announcement could not be deleted. Check your connection and try again.'

export function ChampionDeleteDialog({ announcement, onClose, onDeleted }: {
  announcement: { id: string; title: string }
  onClose: () => void
  onDeleted: () => void
}) {
  async function remove() {
    const fd = new FormData()
    fd.set('announcement_id', announcement.id)
    try {
      const result = await deleteAnnouncementAction(fd)
      if (result?.error) return { error: result.error }
    } catch {
      return { error: DELETE_OFFLINE }
    }
  }

  return (
    <ConfirmDialog
      title="Delete this announcement?"
      tone="danger"
      icon={AI.trash}
      confirmLabel="Yes, delete"
      pendingLabel="Deleting…"
      onConfirm={remove}
      onClose={onClose}
      onDone={onDeleted}
    >
      <p className="m-0 mb-1 break-words font-semibold text-hmm-ink">{announcement.title}</p>
      <p className="m-0">It will be removed for everyone straight away. This can’t be undone.</p>
    </ConfirmDialog>
  )
}
