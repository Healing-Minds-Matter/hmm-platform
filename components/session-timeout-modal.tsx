'use client'

import { useEffect, useRef, useState } from 'react'
import { isTopModal, popModal, pushModal } from '@/lib/modal-focus'

interface Props {
  secondsLeft:  number
  onStayActive: () => void
  /** HMM-360: "Sign out" now, next to "Stay signed in". */
  onSignOut?:   () => void
}

// Shown 2 minutes before the idle sign-out (lib/session-policy.ts). The
// countdown itself is driven by hooks/use-session-timeout.ts.
//
// It joins the shared pop-up stack (lib/modal-focus.ts) so a pop-up open
// underneath stops reacting to keys while the warning shows: Tab stays on
// "Stay signed in" (and "Sign out", HMM-360), and Esc does nothing (it neither
// closes the pop-up underneath nor counts as staying signed in). When it
// closes, focus goes back to wherever it was before the warning appeared.
export function SessionTimeoutModal({ secondsLeft, onStayActive, onSignOut }: Props) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const signOutRef = useRef<HTMLButtonElement>(null)
  const [leaving, setLeaving] = useState(false)
  const [previousFocus] = useState<Element | null>(() => (typeof document === 'undefined' ? null : document.activeElement))

  useEffect(() => {
    const id = pushModal()
    buttonRef.current?.focus()

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isTopModal(id)) return
      if (e.key === 'Tab') {
        e.preventDefault()
        e.stopPropagation()
        // Tab and Shift+Tab move between the warning's buttons only.
        const other = document.activeElement === buttonRef.current ? signOutRef.current : buttonRef.current
        ;(other ?? buttonRef.current)?.focus()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    // Capture phase on window: runs before any pop-up's document listener.
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      popModal(id)
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected && previousFocus !== document.body) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [previousFocus])

  const m = Math.floor(secondsLeft / 60)
  const s = (secondsLeft % 60).toString().padStart(2, '0')

  return (
    <div className="hmm-fade fixed inset-0 z-[200] flex items-center justify-center bg-hmm-scrim p-4 backdrop-blur-[4px]">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="session-timeout-title"
        aria-describedby="session-timeout-desc"
        className="hmm-pop w-full max-w-[400px] rounded-[20px] border border-hmm-line bg-hmm-surface p-6 text-center text-hmm-ink shadow-hmm-lg font-[family-name:var(--font-inter)]"
      >
        <div aria-hidden="true" className="mx-auto mb-3.5 grid h-[52px] w-[52px] place-items-center rounded-full bg-hmm-amber-tint text-hmm-amber-ink">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </div>
        <h2 id="session-timeout-title" className="mb-1.5 font-[family-name:var(--font-inter)] text-[18px] font-bold leading-[1.3] tracking-normal">
          Session expiring soon
        </h2>
        <p id="session-timeout-desc" className="mb-5 text-[13.5px] leading-[1.55] text-hmm-ink-2">
          You&apos;ll be signed out in{' '}
          <b className="font-semibold tabular-nums text-hmm-amber-ink">
            {m}:{s}
          </b>{' '}
          because you haven&apos;t been active.
        </p>
        <button
          ref={buttonRef}
          type="button"
          onClick={onStayActive}
          className="h-[42px] w-full rounded-xl bg-hmm-amber text-[13.5px] font-semibold text-hmm-on-amber transition-colors hover:bg-hmm-amber-hover focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
        >
          Stay signed in
        </button>
        {onSignOut && (
          <button
            ref={signOutRef}
            type="button"
            disabled={leaving}
            onClick={() => { setLeaving(true); onSignOut() }}
            className="mt-2.5 h-[42px] w-full rounded-xl border border-hmm-line bg-transparent text-[13.5px] font-semibold text-hmm-ink transition-colors hover:bg-hmm-subtle disabled:cursor-progress disabled:opacity-75 focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
          >
            {leaving ? 'Signing out…' : 'Sign out'}
          </button>
        )}
      </div>
    </div>
  )
}
