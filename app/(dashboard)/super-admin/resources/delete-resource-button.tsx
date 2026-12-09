'use client'

// Delete on the resource detail page (portal redesign, Dec 2026, HMM-340):
// a "Delete this resource?" box, then back to the list. Same server action
// as before (deleteResourceAction): it takes only the id, soft-deletes the
// resource and re-checks the caller in the database; its messages (no
// permission, not found, failed) show in the box.

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { deleteResourceAction } from '@/actions/resources'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { DANGER, RI, Svg } from './resource-parts'
import { BASE } from './resource-list'

export const DELETE_OFFLINE = 'This resource could not be deleted. Check your connection and try again.'

export function DeleteResourceButton({ resource }: { resource: { id: string; title: string } }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  async function remove() {
    const fd = new FormData()
    fd.set('resource_id', resource.id)
    try {
      const result = await deleteResourceAction(fd)
      if (result?.error) return { error: result.error }
    } catch {
      return { error: DELETE_OFFLINE }
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={DANGER}>
        <Svg>{RI.trash}</Svg>Delete
      </button>
      {open && (
        <ConfirmDialog
          title="Delete this resource?"
          tone="danger"
          icon={RI.trash}
          confirmLabel="Yes, delete"
          pendingLabel="Deleting…"
          onConfirm={remove}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false)
            router.push(BASE)
            router.refresh()
          }}
        >
          <p className="m-0 mb-1 break-words font-semibold text-hmm-ink">{resource.title}</p>
          <p className="m-0">It will be removed for Champions and Gatekeepers straight away. This can’t be undone.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
