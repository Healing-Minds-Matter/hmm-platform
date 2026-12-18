'use client'

// The Champion's Delete button on an announcement card (redesign task 13): a
// copy of super-admin/announcements/announcement-delete-button.tsx (HMM-464)
// in the redesigned look, so it reads in light and dark mode. Same inline
// "Delete? Yes / No" step, the same server action (a soft delete the
// database checks again) and the same messages when it doesn't go through.

import { useState, useTransition } from 'react'
import { deleteAnnouncementAction } from '@/actions/announcements'
import { AI, ICON_BTN, RING, Svg } from './announcement-parts'

export const DELETE_OFFLINE = 'This announcement could not be deleted. Check your connection and try again.'

export function ChampionDeleteButton({ announcementId }: { announcementId: string }) {
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  // Say why when the delete doesn't go through (no permission, already
  // removed, connection lost) instead of failing silently.
  function remove(fd: FormData) {
    setError(null)
    startTransition(async () => {
      try {
        const result = await deleteAnnouncementAction(fd)
        if (result?.error) setError(result.error)
      } catch {
        setError(DELETE_OFFLINE)
      }
    })
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      {confirm ? (
        <form action={remove} className="flex items-center gap-2 rounded-[10px] border border-hmm-err/40 bg-hmm-err-soft px-2.5 py-1">
          <input type="hidden" name="announcement_id" value={announcementId} />
          <span className="text-[12px] text-hmm-ink">Delete?</span>
          <button type="submit" disabled={isPending} className={`rounded px-1 text-[12px] font-bold text-hmm-err hover:underline disabled:opacity-60 ${RING}`}>
            {isPending ? '…' : 'Yes'}
          </button>
          <button type="button" onClick={() => { setConfirm(false); setError(null) }} className={`rounded px-1 text-[12px] font-semibold text-hmm-ink-2 hover:underline ${RING}`}>
            No
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} aria-label="Delete announcement" className={`${ICON_BTN} h-8! w-8! text-hmm-err! hover:bg-hmm-err-soft!`}>
          <Svg>{AI.trash}</Svg>
        </button>
      )}
      {error && <span role="alert" className="max-w-[220px] text-right text-[12px] leading-snug text-hmm-err">{error}</span>}
    </span>
  )
}
