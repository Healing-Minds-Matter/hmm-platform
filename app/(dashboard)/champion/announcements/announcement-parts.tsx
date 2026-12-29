// Small pieces of the Champion Announcements page (Champion redesign 12),
// copied from the Super Admin page (super-admin/announcements/announcement-parts.tsx):
// tags, icons and the focus-ring classes.

import type { ReactNode } from 'react'
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, BTN_ICON } from '@/components/hmm/ui'
import { PRIORITY_LABEL, STATUS_LABEL, type ChampionAnnouncement, type AnnouncementTab } from './announcement-list'

// Tailwind 4: focus:outline-none sets the outline style to none, so a
// focus-visible ring also needs outline-solid or it is never drawn.
export const RING = 'focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'
export const PRIMARY = `${BTN_PRIMARY} focus-visible:outline-solid`
export const SECONDARY = `${BTN_SECONDARY} focus-visible:outline-solid`
export const DANGER = `${BTN_DANGER} focus-visible:outline-solid`
export const ICON_BTN = `${BTN_ICON} focus-visible:outline-solid`
/**
 * Fixes for the shared parts, applied from the page so components/hmm stays
 * untouched: their buttons (tab bar, toolbar, dropdown) don't add
 * outline-solid; and the tab bar's underline overlap (-mb-px) makes it 1px
 * taller than its scroll box, which showed a small vertical scrollbar.
 */
export const RING_FIX = '[&_button:focus-visible]:outline-solid [&_[role=tablist]]:overflow-y-hidden'

export const AI = {
  megaphone: <><path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z" /><path d="M16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  pin: <path d="M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3z" />,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>,
  cal: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  // New / Edit sheet and Delete (redesign task 13).
  send: <><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4z" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3" /></>,
  alert: <><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></>,
}

const PILL = 'inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold'
// Light mode uses darker text than the theme's ok/err so the small text passes WCAG AA on the soft fill.
const TONE: Record<AnnouncementTab, string> = {
  active: 'bg-hmm-ok-soft text-[#166534] [.hmm-dark_&]:text-hmm-ok',
  scheduled: 'bg-hmm-navy-soft text-hmm-navy',
  drafts: 'bg-hmm-amber-tint text-hmm-amber-ink',
  expired: 'bg-hmm-subtle text-hmm-ink-2',
}

export function StatusTag({ tab }: { tab: AnnouncementTab }) {
  return <span className={`${PILL} ${TONE[tab]}`}><i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{STATUS_LABEL[tab]}</span>
}

export function PriorityTag({ priority }: { priority: ChampionAnnouncement['priority'] }) {
  if (priority === 'standard') return null
  const urgent = priority === 'urgent'
  return (
    <span className={`${PILL} ${urgent ? 'bg-hmm-err-soft text-[#9a3412] [.hmm-dark_&]:text-hmm-err' : 'bg-hmm-amber-tint text-hmm-amber-ink'}`}>
      {urgent && <Svg className="h-3 w-3">{AI.alert}</Svg>}{PRIORITY_LABEL[priority]}
    </span>
  )
}

export function PinnedTag() {
  return <span className={`${PILL} text-hmm-ink-2 shadow-[inset_0_0_0_1px_var(--hmm-line-strong)]`}><Svg className="h-3 w-3">{AI.pin}</Svg>Pinned</span>
}

export function Tags({ a, tab }: { a: ChampionAnnouncement; tab: AnnouncementTab }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      <StatusTag tab={tab} />
      <PriorityTag priority={a.priority} />
      {a.is_pinned && <PinnedTag />}
    </span>
  )
}

export const Svg = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
