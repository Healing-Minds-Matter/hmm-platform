'use client'

// Champion page "Deactivate" / "Reactivate" (portal redesign, Dec 2026).
// Deactivate opens the shared question (../champion-deactivate-confirm.tsx) in
// a small panel under the button; Esc or Cancel closes it and returns focus.
// Reactivate goes to the existing step that confirms or reassigns the club
// first (Story 8.3).

import Link from 'next/link'
import { useRef, useState } from 'react'
import { STATUS_BTN } from '../../clubs/club-status-confirm'
import { ChampionDeactivateConfirm, SOLE_CHAMPION_WARNING } from '../champion-deactivate-confirm'

const REFRESH = <><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>

export function ChampionStatusControls({ champion }: { champion: { id: string; full_name: string; is_active: boolean } }) {
  const [open, setOpen] = useState(false)
  const [soleWarning, setSoleWarning] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); requestAnimationFrame(() => button.current?.focus()) }

  if (!champion.is_active) {
    return (
      <div className="relative max-sm:flex-1">
        <Link href={`/super-admin/champions/${champion.id}/reactivate`} className={`w-full ${STATUS_BTN} bg-hmm-amber text-hmm-on-amber hover:opacity-90`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">{REFRESH}</svg>
          Reactivate
        </Link>
        {soleWarning && (
          <div role="status" className="absolute right-0 top-[calc(100%+8px)] z-30 w-[min(340px,calc(100vw-32px))] rounded-2xl border border-hmm-warn/40 bg-hmm-surface p-3.5 text-[12.5px] font-semibold text-hmm-warn shadow-[0_18px_40px_-16px_rgba(2,12,27,.45)]">
            {SOLE_CHAMPION_WARNING}
            <button type="button" onClick={() => setSoleWarning(false)} className="ml-2 font-semibold text-hmm-link underline">Dismiss</button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="relative max-sm:flex-1">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={`w-full ${STATUS_BTN} border border-hmm-err/40 text-hmm-err hover:bg-hmm-err-soft`}
      >
        Deactivate
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Deactivate champion"
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}
          className="absolute right-0 top-[calc(100%+8px)] z-30 w-[min(360px,calc(100vw-32px))] rounded-2xl border border-hmm-line bg-hmm-surface p-4 shadow-[0_18px_40px_-16px_rgba(2,12,27,.45)]"
        >
          <ChampionDeactivateConfirm champion={champion} onCancel={close} onDone={sole => { setOpen(false); setSoleWarning(sole) }} />
        </div>
      )}
    </div>
  )
}

