'use client'

// Short "saved" message for the redesigned pages (portal redesign, Dec 2026,
// HMM-496), the design's "toast": a small pill at the bottom centre that shows
// for about 2.6 seconds after a change was saved, and is read out politely by
// screen readers. It never takes focus and never blocks a click.
//
// Put the provider in the page's layout, around everything that saves. It must
// sit outside the side sheets, so the message outlives the sheet that closes:
//
//   <SavedMessageProvider>{children}{modal}</SavedMessageProvider>
//
// Then, in any client component inside it:
//
//   const showSaved = useSavedMessage()
//   …
//   if (result.success) showSaved('Exception revoked')
//
// Only call it once the server has confirmed the save. A failed save shows its
// error next to the form or button instead, never here.

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** How long the message stays, from the design. */
export const SAVED_MESSAGE_MS = 2600
const FADE_MS = 200

// Without a provider nothing is shown, so a shared form still works elsewhere.
const SavedMessageContext = createContext<(text: string) => void>(() => {})

/** Returns a function that shows a short message. It stays the same between renders. */
export const useSavedMessage = () => useContext(SavedMessageContext)

const noSubscription = () => () => {}

export function SavedMessageProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ id: number; text: string; leaving: boolean } | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const nextId = useRef(0)
  const inBrowser = useSyncExternalStore(noSubscription, () => true, () => false)

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }, [])

  const show = useCallback((text: string) => {
    clearTimers()
    // A new id each time, so the same words twice in a row are read out twice.
    setMessage({ id: ++nextId.current, text, leaving: false })
    timers.current = [
      setTimeout(() => setMessage(m => m && { ...m, leaving: true }), SAVED_MESSAGE_MS),
      setTimeout(() => setMessage(null), SAVED_MESSAGE_MS + FADE_MS),
    ]
  }, [clearTimers])

  useEffect(() => clearTimers, [clearTimers])

  return (
    <SavedMessageContext.Provider value={show}>
      {children}
      {/* In <body>, so no card or sheet can trap or cover it: above sheets and
          dialogs (z-50), below the session-timeout warning (z-200). The box is
          always there, because screen readers only announce changes inside a
          live region that already exists. */}
      {inBrowser && createPortal(
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(24px+env(safe-area-inset-bottom,0px))] z-[90] flex justify-center px-4 font-[family-name:var(--font-inter)]"
        >
          {message && (
            <span
              key={message.id}
              className={`max-w-full break-words rounded-[10px] bg-hmm-ink px-4 py-2.5 text-center text-[13px] text-hmm-page animate-[hmm-rise_.2s_ease] transition-opacity duration-200 motion-reduce:animate-none motion-reduce:transition-none ${message.leaving ? 'opacity-0' : ''}`}
            >
              {message.text}
            </span>
          )}
        </div>,
        document.body,
      )}
    </SavedMessageContext.Provider>
  )
}
