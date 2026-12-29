'use client'

// Club page "Pause club" / "Reactivate club" button (portal redesign, Dec
// 2026). Opens the shared confirmation (../club-status-confirm.tsx) in a small
// panel under the button; Esc or Cancel closes it and returns focus.

import { useRef, useState } from 'react'
import { ClubStatusConfirm, SECONDARY_BTN, STATUS_BTN } from '../club-status-confirm'

export function ClubStatusControl({ club, champions, gatekeepers }: {
  club: { id: string; name: string; is_active: boolean }
  champions: number
  gatekeepers: number
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); requestAnimationFrame(() => button.current?.focus()) }

  return (
    <div className="relative max-sm:flex-1">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={`w-full ${club.is_active ? `${STATUS_BTN} border border-hmm-err/40 text-hmm-err hover:bg-hmm-err-soft` : SECONDARY_BTN}`}
      >
        {club.is_active ? 'Pause club' : 'Reactivate club'}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={club.is_active ? 'Pause club' : 'Reactivate club'}
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}
          className="absolute right-0 top-[calc(100%+8px)] z-30 w-[min(360px,calc(100vw-32px))] rounded-2xl border border-hmm-line bg-hmm-surface p-4 shadow-[0_18px_40px_-16px_rgba(2,12,27,.45)]"
        >
          <ClubStatusConfirm club={club} champions={champions} gatekeepers={gatekeepers} onClose={close} />
        </div>
      )}
    </div>
  )
}
