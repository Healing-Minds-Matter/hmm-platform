'use client'

// The side panel for reading one announcement (Champion redesign 12), copied
// from super-admin/announcements/announcement-sheet.tsx. Same look as the shared SideSheet
// (components/hmm/side-sheet.tsx), built on ModalOverlay's 'sheet' variant:
// a real dialog named by its title, focus kept inside, Escape or a click on
// the dimmed page closes it, and focus goes back to what opened it. Its own
// header so the Close button gets a visible focus ring (outline-solid).

import type { ReactNode } from 'react'
import { ModalOverlay } from '@/components/modal-overlay'
import { AI, ICON_BTN, Svg } from './announcement-parts'

/** The panel's solid surface; header, scrolling body and footer go inside. */
export const SHEET_SHELL = 'flex h-full flex-col border-l border-hmm-line bg-hmm-surface font-[family-name:var(--font-inter)] text-hmm-ink shadow-[-24px_0_60px_-30px_rgba(2,12,27,.5)]'

export function AnnouncementSheet({ title, eyebrow, extra, onClose, width = 560, children }: {
  title: string
  eyebrow?: string
  extra?: ReactNode
  onClose: () => void
  width?: number
  children: ReactNode
}) {
  return (
    <ModalOverlay onClose={onClose} variant="sheet" maxWidth={width}>
      <div className={SHEET_SHELL}>
        <SheetHead title={title} eyebrow={eyebrow} extra={extra} onClose={onClose} />
        {children}
      </div>
    </ModalOverlay>
  )
}

/** Header with the megaphone badge, title and Close (also the New / Edit sheet's, task 13). */
export function SheetHead({ title, eyebrow, extra, onClose }: { title: string; eyebrow?: string; extra?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-sm:px-4">
      <span aria-hidden="true" className="grid h-12 w-12 flex-none place-items-center rounded-[13px] bg-hmm-amber-tint text-hmm-amber-ink">
        <Svg className="h-[22px] w-[22px]">{AI.megaphone}</Svg>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {eyebrow && <span className="text-[12px] text-hmm-muted">{eyebrow}</span>}
        <h2 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink">{title}</h2>
        {extra != null && <span className="mt-1.5">{extra}</span>}
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className={ICON_BTN}>
        <Svg className="h-[19px] w-[19px]"><path d="M6 6l12 12M18 6 6 18" /></Svg>
      </button>
    </div>
  )
}
