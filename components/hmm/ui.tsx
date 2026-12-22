// Basic pieces shared by the redesign building blocks (portal redesign, Dec
// 2026, HMM-467): the line-icon wrapper, a few icons, and the button / field
// classes. They copy the look of the Clubs, Champions and Gatekeepers pages
// (clubs/club-sheet.tsx, clubs/club-status-confirm.tsx) so new pages match
// without importing from another page's folder.

import type { ReactNode } from 'react'

/** A 24×24 line icon; pass its SVG paths as children. Hidden from screen readers. */
export const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)

export const HI = {
  x: <path d="M6 6l12 12M18 6 6 18" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  warn: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  refresh: <><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>,
  inbox: <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z" /></>,
}

const FOCUS = 'focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'

export const BTN = `inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-[13.5px] font-semibold transition-colors ${FOCUS} disabled:cursor-not-allowed disabled:opacity-50`
export const BTN_PRIMARY = `${BTN} bg-hmm-amber text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] hover:bg-hmm-amber-hover`
export const BTN_SECONDARY = `${BTN} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle`
// Danger sits on the plain surface, not the soft red the club pages use: red
// text on soft red is 4.4:1 in light mode, under WCAG AA's 4.5:1 for small text.
export const BTN_DANGER = `${BTN} border border-hmm-err/40 bg-hmm-surface text-hmm-err hover:border-hmm-err`
/** Square icon-only button, e.g. a sheet's Close. Give it an aria-label. */
export const BTN_ICON = `grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle ${FOCUS}`

export const LABEL = 'text-[13px] font-semibold text-hmm-ink'
export const CONTROL = 'w-full rounded-xl border border-hmm-line-strong bg-hmm-surface text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:border-transparent focus:outline-2 focus:outline-hmm-focus aria-invalid:border-hmm-err aria-invalid:bg-hmm-err-soft'

/** Small uppercase heading used above groups (sheet sections, panel sections). */
export const EYEBROW = 'm-0 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted'
