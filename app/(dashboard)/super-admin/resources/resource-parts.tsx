// Small pieces of the redesigned Resources pages (portal redesign, Dec 2026,
// HMM-340): icons, the status pill, the type badge and the focus-ring classes.
// Work in server and client components. Colours come from the shared hmm
// theme (light + dark), not the old design-tokens.ts (still used by the
// Champion portal's resources page).

import type { ReactNode } from 'react'
import { BTN_DANGER, BTN_ICON, BTN_PRIMARY, BTN_SECONDARY } from '@/components/hmm/ui'
import { STATUS_LABEL, typeLabel, type ResourceStatus } from './resource-list'

// Tailwind 4: focus:outline-none sets the outline style to none, so a
// focus-visible ring also needs outline-solid or it is never drawn (bug F2).
export const RING = 'focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'
export const PRIMARY = `${BTN_PRIMARY} focus-visible:outline-solid`
export const SECONDARY = `${BTN_SECONDARY} focus-visible:outline-solid`
export const DANGER = `${BTN_DANGER} focus-visible:outline-solid`
export const ICON_BTN = `${BTN_ICON} focus-visible:outline-solid`
/** The shared parts' buttons (toolbar, dropdown, sheet Close) don't add outline-solid; this adds it from the page. */
export const RING_FIX = '[&_button:focus-visible]:outline-solid [&_a:focus-visible]:outline-solid'

export const Svg = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)

export const RI = {
  book: <path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2h13" />,
  video: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></>,
  doc: <><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5M8 13h8M8 17h5" /></>,
  article: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h5" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  trash: <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />,
  ext: <path d="M14 4h6v6M10 14 20 4M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  tag: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
  back: <path d="m15 18-6-6 6-6" />,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  upload: <><path d="M7 18a5 5 0 0 1-.9-9.9A6 6 0 0 1 17.6 7 4.5 4.5 0 0 1 17 18" /><path d="M12 12v9M8.5 15.5 12 12l3.5 3.5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  cal: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  champ: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  gk: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  warn: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  sortDown: <path d="M12 5v14M6 13l6 6 6-6" />,
  sortUp: <path d="M12 19V5M6 11l6-6 6 6" />,
}

const TYPE_ICON: Record<string, ReactNode> = { video: RI.video, document: RI.doc, article: RI.article, other: RI.doc }
// Icon tile tints per type; light text colours are 4.5:1+ on their tint, dark mode uses the theme ink.
const TYPE_TONE: Record<string, string> = {
  video: 'bg-hmm-navy-soft text-hmm-navy',
  document: 'bg-hmm-amber-tint text-hmm-amber-ink',
  article: 'bg-hmm-teal-soft text-[#0B6B60] [.hmm-dark_&]:text-hmm-teal',
  other: 'bg-hmm-subtle text-hmm-ink-2',
}

export function typeIcon(type: string): ReactNode {
  return TYPE_ICON[type] ?? RI.doc
}

/** The rounded icon tile for a resource type. */
export function TypeTile({ type, size = 'md' }: { type: string; size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-12 w-12 rounded-[13px]' : 'h-9 w-9 rounded-[10px]'
  return (
    <span aria-hidden="true" className={`grid flex-none place-items-center ${box} ${TYPE_TONE[type] ?? TYPE_TONE.other}`}>
      <Svg className={size === 'lg' ? 'h-[22px] w-[22px]' : 'h-[18px] w-[18px]'}>{typeIcon(type)}</Svg>
    </span>
  )
}

const DOT: Record<string, string> = { video: 'bg-hmm-navy', document: 'bg-hmm-amber', article: 'bg-hmm-teal', other: 'bg-hmm-muted' }

/** "● Video" for the Type column. */
export function TypeDot({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-hmm-ink-2">
      <i aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[type] ?? DOT.other}`} />{typeLabel(type)}
    </span>
  )
}

const PILL = 'inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold'
// Light mode uses darker text than the theme's ok colour so the small text passes WCAG AA on the soft fill.
const TONE: Record<ResourceStatus, string> = {
  live: 'bg-hmm-ok-soft text-[#166534] [.hmm-dark_&]:text-hmm-ok',
  scheduled: 'bg-hmm-navy-soft text-hmm-navy',
  draft: 'bg-hmm-amber-tint text-hmm-amber-ink',
}

export function StatusPill({ status }: { status: ResourceStatus }) {
  return (
    <span className={`${PILL} ${TONE[status]}`}>
      <i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{STATUS_LABEL[status]}
    </span>
  )
}

/** The note under the list: how files and visibility work (all of it enforced by the database). */
export function PrivateStorageNote() {
  return (
    <p className="flex items-start gap-2 px-1 text-[12.5px] text-hmm-ink-2">
      <Svg className="mt-px h-4 w-4 flex-none">{RI.lock}</Svg>
      <span>
        Files are stored privately. Champions and Gatekeepers only see a resource once it is published, its go-live
        date has arrived and it is set as visible to them.
      </span>
    </p>
  )
}
