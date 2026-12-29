'use client'

import { useEffect, useRef, useState } from 'react'
import { formatOrgTime } from '@/lib/org-date'
import { isTopModal, popModal, pushModal } from '@/lib/modal-focus'

/** "2:15 pm": the sign-out time in Sri Lanka time. */
export function signOutTimeLabel(endsAt: number): string {
  return formatOrgTime(new Date(endsAt), { hour: 'numeric', minute: '2-digit', hour12: true }, 'en-GB')
    .replace(/\s?([ap])\.?m\.?$/i, ' $1m')
    .toLowerCase()
}

// HMM-573: shown 5 minutes before the 12-hour sign-out (lib/session-policy.ts).
// There is no way to stay signed in, only OK. Same pop-up behaviour as the
// idle warning: it takes focus, Tab stays on OK, Esc does nothing, and focus
// goes back where it was when it closes.
export function MaxSessionNotice({ endsAt, onOk }: { endsAt: number; onOk: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [previousFocus] = useState<Element | null>(() => (typeof document === 'undefined' ? null : document.activeElement))

  useEffect(() => {
    const id = pushModal()
    buttonRef.current?.focus()
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isTopModal(id)) return
      if (e.key === 'Tab' || e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        buttonRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      popModal(id)
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected && previousFocus !== document.body) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [previousFocus])

  return (
    <div className="hmm-fade fixed inset-0 z-[200] flex items-center justify-center bg-hmm-scrim p-4 backdrop-blur-[4px]">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="max-session-title"
        aria-describedby="max-session-desc"
        className="hmm-pop w-full max-w-[400px] rounded-[20px] border border-hmm-line bg-hmm-surface p-6 text-center text-hmm-ink shadow-hmm-lg font-[family-name:var(--font-inter)]"
      >
        <h2 id="max-session-title" className="mb-1.5 font-[family-name:var(--font-inter)] text-[18px] font-bold leading-[1.3] tracking-normal">
          You&apos;ll be signed out soon
        </h2>
        <p id="max-session-desc" className="mb-5 text-[13.5px] leading-[1.55] text-hmm-ink-2">
          For your security, you&apos;ll be signed out at{' '}
          <b className="font-semibold tabular-nums text-hmm-amber-ink">{signOutTimeLabel(endsAt)}</b>{' '}
          (Sri Lanka time). Save your work.
        </p>
        <button
          ref={buttonRef}
          type="button"
          onClick={onOk}
          className="h-[42px] w-full rounded-xl bg-hmm-amber text-[13.5px] font-semibold text-hmm-on-amber transition-colors hover:bg-hmm-amber-hover focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
        >
          OK
        </button>
      </div>
    </div>
  )
}
