// Champion panel styles and icons (redesign step 4b), in a plain module so the
// Gatekeeper page (a server component) and the client forms can both use them.
// panel-ui.tsx re-exports everything here.
import type { ReactNode } from 'react'

export const FOCUS = 'focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus'
const BTN = `inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-[13.5px] font-semibold transition-colors ${FOCUS} focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50`
export const PRIMARY_BTN = `${BTN} bg-hmm-amber text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] hover:bg-hmm-amber-hover`
export const SECONDARY_BTN = `${BTN} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle`
export const ERR_BTN = `${BTN} bg-[#B23A0B] text-white hover:bg-[#983108]`
export const GHOST_ERR_BTN = `${BTN} border border-hmm-err-soft bg-transparent text-hmm-err hover:bg-hmm-err-soft`
export const LINK_BTN = `rounded-[2px] text-[12.5px] font-semibold text-hmm-link hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline ${FOCUS}`

export const LABEL = 'text-[13px] font-semibold text-hmm-ink'
const CONTROL_BASE = 'w-full min-w-0 border border-hmm-line-strong text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:border-transparent focus:outline-2 focus:outline-solid focus:outline-hmm-focus aria-invalid:border-hmm-err aria-invalid:bg-hmm-err-soft'
/** A text, email, phone or date box (color-scheme: the date box's calendar icon follows the theme). */
export const INPUT = `${CONTROL_BASE} h-10 rounded-xl bg-hmm-surface px-3 [color-scheme:light] [.hmm-dark_&]:[color-scheme:dark]`
/** A drop-down list. */
export const SELECT = `${CONTROL_BASE} h-[42px] cursor-pointer appearance-none rounded-xl bg-hmm-surface bg-[length:12px] bg-[right_13px_center] bg-no-repeat pr-[34px] pl-3 [&_option]:text-hmm-ink`
export const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`

export const I = {
  x: <path d="M6 6l12 12M18 6 6 18" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  phone: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>,
  club: <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  file: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></>,
  upload: <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />,
  download: <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  checkCircle: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  warn: <><path d="M12 3 2 20h20L12 3z" /><path d="M12 10v4M12 17h.01" /></>,
  reactivate: <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  left: <path d="m15 18-6-6 6-6" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
}

export function Icon({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none ${className}`}>
      {children}
    </svg>
  )
}
