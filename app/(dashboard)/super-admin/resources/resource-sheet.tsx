'use client'

// The side sheet frame for Create / Edit Resource and the categories manager
// (portal redesign, Dec 2026, HMM-340). Same look as the shared SideSheet
// (components/hmm/side-sheet.tsx) and built on the same ModalOverlay 'sheet'
// variant: a real dialog named by its title, focus kept inside, Escape or a
// click on the dimmed page closes it, and focus goes back to what opened it.
// Its own header so the Close button gets a visible focus ring
// (outline-solid, bug F2) without editing components/hmm.
//
// Opened from the list (an intercepted route) it slides in over the page;
// opened directly (a link or a reload: /new, /[id]/edit, /categories) the
// same panel is shown as a card on the page.

import type { ReactNode } from 'react'
import { ModalOverlay } from '@/components/modal-overlay'
import { ICON_BTN, Svg } from './resource-parts'

/** The panel's solid surface; header, scrolling body and footer go inside. */
export const SHEET_SHELL = 'flex h-full flex-col border-l border-hmm-line bg-hmm-surface font-[family-name:var(--font-inter)] text-hmm-ink shadow-[-24px_0_60px_-30px_rgba(2,12,27,.5)] [&_a:focus-visible]:outline-solid [&_button:focus-visible]:outline-solid'

export const SHEET_WIDTH = 600

export function SheetHead({ icon, title, sub, extra, onClose }: { icon: ReactNode; title: string; sub?: string; extra?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-sm:px-4">
      <span aria-hidden="true" className="grid h-12 w-12 flex-none place-items-center rounded-[13px] bg-hmm-amber-tint text-hmm-amber-ink">
        <Svg className="h-[22px] w-[22px]">{icon}</Svg>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink">{title}</h2>
        {sub && <span className="text-[12.5px] text-hmm-muted">{sub}</span>}
        {extra != null && <span className="mt-1.5">{extra}</span>}
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className={ICON_BTN}>
        <Svg className="h-[19px] w-[19px]"><path d="M6 6l12 12M18 6 6 18" /></Svg>
      </button>
    </div>
  )
}

/** Over the list: slides in from the right. */
export function ResourceSheetModal({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <ModalOverlay onClose={onClose} variant="sheet" maxWidth={SHEET_WIDTH}>
      <div className={SHEET_SHELL}>{children}</div>
    </ModalOverlay>
  )
}

/** Opened directly: the same panel as a card on the page. */
export function StandaloneSheet({ children }: { children: ReactNode }) {
  return (
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(1000px,calc(100dvh-120px))] max-w-[600px] overflow-hidden rounded-2xl border border-hmm-line">
        <div className={SHEET_SHELL}>{children}</div>
      </div>
    </div>
  )
}

// Form controls in the hmm look. focus:outline-solid is needed for the ring to show (Tailwind 4).
export const FIELD_LABEL = 'mb-1.5 block text-[13px] font-semibold text-hmm-ink'
export const CONTROL = 'w-full rounded-xl border border-hmm-line-strong bg-hmm-surface px-3.5 text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:border-transparent focus:outline-2 focus:outline-solid focus:outline-hmm-focus aria-invalid:border-hmm-err aria-invalid:bg-hmm-err-soft'
export const INPUT = `${CONTROL} h-10`
export const TEXTAREA = `${CONTROL} py-2.5`
export const HELP = 'mt-1.5 text-[12px] text-hmm-muted'
/** FieldError's red, lifted in dark mode so it keeps 4.5:1 on the dark surface. */
export const ERR_DARK = '[.hmm-dark_&]:text-[#F87171]'
export const REQ = <span aria-hidden="true" className="text-hmm-err"> *</span>
