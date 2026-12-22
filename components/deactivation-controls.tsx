'use client'

import { useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { ModalOverlay } from '@/components/modal-overlay'
import { ERR_BTN, GHOST_ERR_BTN, I, Icon, Note, PRIMARY_BTN, SECONDARY_BTN } from '@/components/champion-gatekeepers/panel-ui'

interface ActionResult {
  error?: string
  success?: boolean
}

// Shared Deactivate (confirmation popup) + Reactivate (link) controls for any
// person-record entity (Champion, Gatekeeper, ...). Scoped via props rather
// than duplicated per entity type — entityLabel/entityIdFieldName/reactivateHref
// carry the only real differences; extraWarning lets a caller surface an
// entity-specific post-deactivation notice (e.g. Champion's "sole champion in
// club" case) without forking the whole component for it.
//
// Only the Champion's Gatekeeper page uses it now. Redesign step 4b (Dec 2026)
// gave it the Champion design's look (the red confirm box); the words, the
// server action and the Reactivate link are the same as before. If the server
// refuses, the box stays open and says why. The box is drawn in <body>, so it
// covers the whole screen when opened from inside a side panel too.
export function DeactivationControls<TState extends ActionResult>({
  entityId,
  entityIdFieldName,
  entityLabel,
  isActive,
  reactivateHref,
  deactivateAction,
  extraWarning,
  savedMessage,
  onDone,
}: {
  entityId: string
  entityIdFieldName: string
  entityLabel: string
  isActive: boolean
  reactivateHref: string
  deactivateAction: (prev: TState | null, formData: FormData) => Promise<TState | null>
  extraWarning?: (result: TState | null) => string | null | undefined
  /** Shown briefly once the server has confirmed the deactivation. */
  savedMessage?: string
  /** Inside a side panel: closes it after deactivating, and Reactivate takes its place. */
  onDone?: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const showSaved = useSavedMessage()
  const router = useRouter()

  if (!isActive) {
    return (
      <Link href={reactivateHref} replace={!!onDone} className={PRIMARY_BTN}>
        <Icon>{I.reactivate}</Icon>
        Reactivate
      </Link>
    )
  }

  if (warning) {
    return (
      <div className="rounded-xl bg-hmm-warn-soft px-3.5 py-2.5 text-[13px] text-hmm-ink">
        {warning}
        <button onClick={() => setWarning(null)} className="ml-2 font-semibold text-hmm-link underline">Dismiss</button>
      </div>
    )
  }

  return (
    <>
      <button type="button" onClick={() => { setError(null); setConfirm(true) }} className={GHOST_ERR_BTN}>
        Deactivate
      </button>

      {confirm && createPortal(
        <ModalOverlay onClose={() => setConfirm(false)} maxWidth={460} backdropClassName="z-[60] bg-hmm-scrim">
          <div className="overflow-hidden rounded-[20px] border border-hmm-glass-line bg-hmm-glass-strong font-[family-name:var(--font-inter)] text-hmm-ink shadow-[var(--hmm-shadow-lg)] backdrop-blur-[18px] backdrop-saturate-150">
            <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px]">
              <span aria-hidden="true" className="grid h-12 w-12 flex-none place-items-center rounded-[13px] bg-hmm-err-soft text-hmm-err">
                <Icon className="h-[22px] w-[22px]">{I.warn}</Icon>
              </span>
              <h1 className="m-0 min-w-0 flex-1 self-center font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink">Deactivate {entityLabel}</h1>
              <button
                type="button"
                onClick={() => setConfirm(false)}
                aria-label="Close"
                className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus"
              >
                <Icon className="h-[19px] w-[19px]">{I.x}</Icon>
              </button>
            </div>
            <div className="flex flex-col gap-3 px-6 py-5">
              {error && <Note tone="err" role="alert">{error}</Note>}
              <div className="flex items-start gap-3 rounded-hmm-lg border border-hmm-glass-line bg-hmm-hover px-4 py-3.5 text-[13.5px] leading-[1.55] text-hmm-ink">
                <Icon className="mt-px h-[18px] w-[18px] text-hmm-err">{I.info}</Icon>
                <p className="m-0">
                  This will immediately revoke the {entityLabel.toLowerCase()}&apos;s login access. Their club assignment
                  and historical data will be preserved and unaffected — this can be undone at any time via Reactivate.
                </p>
              </div>
            </div>
            <form
              action={(fd) => startTransition(async () => {
                setError(null)
                const result = await deactivateAction(null, fd)
                if (result?.error) { setError(result.error); return }
                const nextWarning = extraWarning?.(result)
                if (nextWarning) setWarning(nextWarning)
                if (savedMessage && result?.success) showSaved(savedMessage)
                setConfirm(false)
                if (onDone) onDone()
                else router.refresh()
              })}
              className="flex flex-wrap items-center justify-end gap-2.5 border-t border-hmm-line px-6 py-4"
            >
              <input type="hidden" name={entityIdFieldName} value={entityId} />
              <button type="button" onClick={() => setConfirm(false)} className={SECONDARY_BTN}>
                Cancel
              </button>
              <button type="submit" disabled={isPending} className={ERR_BTN}>
                {isPending ? 'Deactivating…' : 'Yes, Deactivate'}
              </button>
            </form>
          </div>
        </ModalOverlay>,
        document.body,
      )}
    </>
  )
}
