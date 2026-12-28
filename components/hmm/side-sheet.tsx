'use client'

// Side sheet for the redesigned pages (portal redesign, Dec 2026, HMM-467):
// a full-height panel that slides in from the right, like Create / Edit club
// and the quick views. Built on ModalOverlay's 'sheet' variant, so it is a
// real dialog named by its title: focus moves in, Tab stays inside, Escape or
// a click on the dimmed page closes it, and focus goes back to what opened it.
//
//   <SideSheet title="Edit event" sub="Saturday 12 Dec" onClose={close}>
//     <form className={SHEET_FORM} action={…}>
//       <SheetBody>
//         <SheetSection title="Details">…fields…</SheetSection>
//       </SheetBody>
//       <SheetFooter hint="Changes are saved for everyone.">
//         <button type="button" className={BTN_SECONDARY} onClick={close}>Cancel</button>
//         <button type="submit" className={BTN_PRIMARY}>Save</button>
//       </SheetFooter>
//     </form>
//   </SideSheet>

import { useId, type ReactNode, type RefObject } from 'react'
import { ModalOverlay } from '@/components/modal-overlay'
import { BTN_ICON, EYEBROW, HI, Icon } from './ui'

/** Put on a <form> that wraps SheetBody + SheetFooter, so the body scrolls and the footer stays put. */
export const SHEET_FORM = 'flex min-h-0 flex-1 flex-col'

export function SideSheet({ title, sub, badge, badgeMuted = false, extra, onClose, width = 560, returnFocusRef, children }: {
  /** The sheet's heading; also its name for screen readers. */
  title: string
  /** A short line under the title. */
  sub?: ReactNode
  /** An icon (from HI) or initials, shown in a rounded square. */
  badge?: ReactNode
  /** Grey badge instead of amber, e.g. for something inactive. */
  badgeMuted?: boolean
  /** Extra line under the sub, e.g. a status pill. */
  extra?: ReactNode
  onClose: () => void
  /** Panel width in px on wide screens; phones always get the full width. */
  width?: number
  /** Where focus goes on close if the opener is gone. */
  returnFocusRef?: RefObject<HTMLElement | null>
  /** SheetBody and SheetFooter, or a form (SHEET_FORM) that holds them. */
  children: ReactNode
}) {
  return (
    <ModalOverlay onClose={onClose} variant="sheet" maxWidth={width} returnFocusRef={returnFocusRef}>
      {/* Solid surface, like the club sheets: a see-through panel looked grey over the dimmed page. */}
      <div className="flex h-full flex-col border-l border-hmm-line bg-hmm-surface font-[family-name:var(--font-inter)] text-hmm-ink shadow-[-24px_0_60px_-30px_rgba(2,12,27,.5)]">
        <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-sm:px-4">
          {badge != null && (
            <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-[13px] text-[15px] font-bold ${badgeMuted ? 'bg-hmm-subtle text-hmm-muted' : 'bg-hmm-amber-tint text-hmm-amber-ink'}`}>
              {typeof badge === 'string' ? badge : <Icon className="h-[22px] w-[22px]">{badge}</Icon>}
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink">{title}</h2>
            {sub != null && <span className="truncate text-[12.5px] text-hmm-muted">{sub}</span>}
            {extra != null && <span className="mt-1.5">{extra}</span>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={BTN_ICON}>
            <Icon className="h-[19px] w-[19px]">{HI.x}</Icon>
          </button>
        </div>
        {children}
      </div>
    </ModalOverlay>
  )
}

/** The scrolling middle of a sheet. */
export function SheetBody({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">{children}</div>
}

/** A titled group of fields in a soft card. */
export function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className={`${EYEBROW} mb-2`}>{title}</h3>
      <div className="grid gap-3.5 rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-4">{children}</div>
    </section>
  )
}

/** The bottom bar with the sheet's buttons; the hint is hidden on phones to leave room. */
export function SheetFooter({ hint, children }: { hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4 max-sm:[&>button]:flex-1">
      {hint && <span className="flex-1 text-[12px] text-hmm-muted max-sm:hidden">{hint}</span>}
      {children}
    </div>
  )
}
