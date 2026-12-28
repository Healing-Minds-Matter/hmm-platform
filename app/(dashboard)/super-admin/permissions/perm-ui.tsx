// Small display pieces shared by the Permissions tabs (portal redesign, Dec
// 2026, HMM-346). Same look as the Clubs, Champions and Gatekeepers pages.
// Server-safe: no hooks.

import Link from 'next/link'
import type { ReactNode } from 'react'
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, Icon } from '@/components/hmm/ui'
import { FOCUS_RING, initials, type Tone } from './permissions-view'

// The shared button classes plus the outline style Tailwind v4 needs for the ring.
export const BTN_P = `${BTN_PRIMARY} focus-visible:outline-solid`
export const BTN_S = `${BTN_SECONDARY} focus-visible:outline-solid`
export const BTN_D = `${BTN_DANGER} focus-visible:outline-solid`
export const BTN_SM = 'h-8! px-3! text-[12.5px]!'
export const LINK = `rounded font-semibold text-hmm-link hover:underline ${FOCUS_RING}`

export const TH = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted max-sm:px-4'
export const TD = 'border-b border-hmm-line px-[18px] py-3 align-middle max-sm:px-4'
// Phones/tablets: the pinned first column takes the theme's solid background.
export const PINNED = 'relative max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface! max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface! max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!'

export const P = {
  plus: <path d="M12 5v14M5 12h14" />,
  key: <><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2 2" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>,
  swap: <><path d="M17 1l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  back: <path d="m15 18-6-6 6-6" />,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /></>,
  community: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>,
  events: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  comms: <><path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z" /><path d="M16 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>,
  library: <><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2" /><path d="M8 7h8M8 11h6" /></>,
  cert: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
}

// HMM-465: in light mode the theme's green on its tint falls under WCAG AA, so
// light mode uses a darker green; dark mode keeps the theme colour.
const PILL: Record<Tone | 'deny', string> = {
  ok: 'bg-hmm-ok-soft text-[#166534] [.hmm-dark_&]:text-hmm-ok',
  deny: 'bg-hmm-err-soft text-[#991b1b] [.hmm-dark_&]:text-hmm-err',
  info: 'bg-hmm-navy-soft text-hmm-link',
  none: 'bg-hmm-subtle text-hmm-ink-2',
}

export function Pill({ tone, children }: { tone: Tone | 'deny'; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold ${PILL[tone]}`}>
      <i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{children}
    </span>
  )
}

export function Avatar({ name, small = false }: { name: string | null | undefined; small?: boolean }) {
  return (
    <span aria-hidden="true" className={`grid flex-none place-items-center rounded-full bg-hmm-navy-soft font-semibold text-hmm-link ${small ? 'h-7 w-7 text-[11px]' : 'h-8 w-8 text-[12px]'}`}>
      {initials(name)}
    </span>
  )
}

/** Avatar, name and a small line under it (club or role). */
export function Person({ name, sub }: { name: string | null | undefined; sub?: string | null }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} />
      <span className="flex min-w-0 flex-col">
        <b className="truncate font-semibold text-hmm-ink">{name ?? '—'}</b>
        {sub && <small className="truncate text-[12px] text-hmm-muted">{sub}</small>}
      </span>
    </span>
  )
}

/** A soft card used for the side panels on the Role defaults tab. */
export function Panel({ title, icon, aside, children, labelId }: { title: string; icon?: ReactNode; aside?: ReactNode; children: ReactNode; labelId: string }) {
  return (
    <section aria-labelledby={labelId} className="hmm-card flex flex-col gap-3 p-[18px] hover:transform-none!">
      <div className="flex items-center gap-2">
        {icon && <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink"><Icon>{icon}</Icon></span>}
        <h2 id={labelId} className="m-0 flex-1 font-[family-name:var(--font-inter)]! text-[14px] font-bold! tracking-normal! text-hmm-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** "← Back to …" above a sub page (a group, a person's full breakdown). */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-1 text-[13px] ${LINK}`}>
      <Icon className="h-4 w-4">{P.back}</Icon>{children}
    </Link>
  )
}
