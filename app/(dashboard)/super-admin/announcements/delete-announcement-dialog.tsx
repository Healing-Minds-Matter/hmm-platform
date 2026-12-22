'use client'

// "Delete this announcement?" box (portal redesign, Dec 2026, HMM-337), used
// by the card's Delete button and the view panel's. Same server action and
// messages as announcement-delete-button.tsx (HMM-464, still used by the
// Champion portal): the action says why a delete didn't go through (no
// permission, already removed), and a lost connection gets its own message.
// The delete itself is a soft delete, checked again in the database.

import { deleteAnnouncementAction } from '@/actions/announcements'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { AI } from './announcement-parts'

export const DELETE_OFFLINE = 'This announcement could not be deleted. Check your connection and try again.'

export function DeleteAnnouncementDialog({ announcement, onClose, onDeleted }: {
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
