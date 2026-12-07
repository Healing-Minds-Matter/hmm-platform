'use client'

// "Are you sure?" box for the redesigned pages (portal redesign, Dec 2026,
// HMM-467): a centred card like Verify on the certification reviews page.
// Built on ModalOverlay: focus stays inside, Escape or a click outside closes
// it (unless it is saving), and focus goes back to what opened it. Focus
// starts on Cancel, so Enter never confirms by accident.
//
//   {open && (
//     <ConfirmDialog
//       title="Delete this announcement?"
//       confirmLabel="Yes, delete" pendingLabel="Deleting…" tone="danger"
//       onConfirm={async () => { const r = await deleteAction(fd); return r?.error ? { error: r.error } : undefined }}
//       onClose={() => setOpen(false)}
//     >
//       Gatekeepers will no longer see it in the app.
//     </ConfirmDialog>
//   )}

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ModalOverlay } from '@/components/modal-overlay'
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, HI, Icon } from './ui'

export type ConfirmResult = { error?: string } | void | undefined

export function ConfirmDialog({ title, children, confirmLabel, pendingLabel = 'Saving…', cancelLabel = 'Cancel', tone = 'primary', icon, onConfirm, onClose, onDone }: {
  /** The question, e.g. "Delete this event?". */
  title: string
  /** What will happen, in a sentence or two. */
  children?: ReactNode
  /** e.g. "Yes, delete". */
  confirmLabel: string
  pendingLabel?: string
  cancelLabel?: string
  /** 'danger' for removing, pausing or deactivating; 'primary' otherwise. */
  tone?: 'primary' | 'danger'
  /** SVG paths for the icon; defaults to a warning sign (danger) or a tick. */
  icon?: ReactNode
  /** Do the change. Return { error } to keep the box open and show the message. */
  onConfirm: () => ConfirmResult | Promise<ConfirmResult>
  /** Cancel, Close, Escape or a click outside. */
  onClose: () => void
  /** After a successful confirm; defaults to onClose. */
  onDone?: () => void
}) {
  const id = useId()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const danger = tone === 'danger'
  const confirmButton = useRef<HTMLButtonElement>(null)

  // The button was disabled while saving, which drops focus; put it back so
  // the user can try again (the message itself is announced by role="alert").
  useEffect(() => { if (error) confirmButton.current?.focus() }, [error])

  async function confirm() {
    setPending(true)
    setError(null)
    try {
      const result = await onConfirm()
      if (result && result.error) {
        setError(result.error)
        setPending(false)
        return
      }
    } catch {
      setError('Something went wrong. Please try again.')
      setPending(false)
      return
    }
    setPending(false)
    ;(onDone ?? onClose)()
  }

  // While saving, Escape and clicks outside don't close the box half-way through.
  const close = () => { if (!pending) onClose() }

  return (
    <ModalOverlay onClose={close} maxWidth={440}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={children != null ? `${id}-text` : undefined}
        aria-busy={pending}
        className="hmm-chrome hmm-pop flex flex-col gap-4 rounded-[20px] border border-hmm-line bg-hmm-surface p-6 font-[family-name:var(--font-inter)] text-hmm-ink shadow-hmm-lg max-sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className={`grid h-10 w-10 flex-none place-items-center rounded-xl ${danger ? 'bg-hmm-err-soft text-hmm-err' : 'bg-hmm-amber-tint text-hmm-amber-ink'}`}>
            <Icon className="h-5 w-5">{icon ?? (danger ? HI.warn : HI.check)}</Icon>
          </span>
          <h2 id={`${id}-title`} className="m-0 min-w-0 flex-1 self-center break-words font-[family-name:var(--font-inter)]! text-[17px] font-bold! tracking-[-0.01em]!">{title}</h2>
        </div>
        {children != null && <div id={`${id}-text`} className="m-0 text-[13.5px] text-hmm-ink-2">{children}</div>}
        {error && (
          // Dark text, red icon and border: red text on the soft red is under AA in light mode.
          <p role="alert" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
            <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{error}</span>
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2.5 max-sm:[&>button]:flex-1">
          <button type="button" autoFocus onClick={close} disabled={pending} className={BTN_SECONDARY}>{cancelLabel}</button>
          <button ref={confirmButton} type="button" onClick={confirm} disabled={pending} className={danger ? BTN_DANGER : BTN_PRIMARY}>
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </ModalOverlay>
  )
}
