// Small pieces of the redesigned Super Admin Events page (portal redesign,
// Dec 2026, HMM-334): focus-ring and button classes, icons, type colours and
// date helpers. Work in server and client components.

import type { CSSProperties, ReactNode } from 'react'
import { BTN_DANGER, BTN_ICON, BTN_PRIMARY, BTN_SECONDARY } from '@/components/hmm/ui'
import { formatOrgDate, formatOrgTime } from '@/lib/org-date'
import { EVENT_TYPE_STYLES, eventTypeLabel } from './event-type'

// Tailwind 4: focus:outline-none sets the outline style to none, so a
// focus-visible ring also needs outline-solid or it is never drawn (F2).
export const RING = 'focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'
export const PRIMARY = `${BTN_PRIMARY} focus-visible:outline-solid`
export const SECONDARY = `${BTN_SECONDARY} focus-visible:outline-solid`
export const DANGER = `${BTN_DANGER} focus-visible:outline-solid`
export const ICON_BTN = `${BTN_ICON} focus-visible:outline-solid`
/** The shared toolbar/dropdown buttons don't add outline-solid; fixed from the page so components/hmm stays untouched. */
export const RING_FIX = '[&_button:focus-visible]:outline-solid'

export const Svg = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)

export const EV_ICON = {
  cal: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  pin: <><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  send: <><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4z" /></>,
  club: <><path d="M3 21h18M5 21V8l7-4 7 4v13" /><path d="M9 21v-6h6v6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>,
  note: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  left: <path d="m15 6-6 6 6 6" />,
  right: <path d="m9 6 6 6-6 6" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  type: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3" fill="currentColor" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
}

// ── Type colours ────────────────────────────────────────────────────────────
// Light: the colours every screen already uses (event-type.ts). Dark: 24% of
// the type colour behind light text, as in the prototype.
export const TYPE_TONE: Record<string, { dot: string }> = {
  qpr_session: { dot: 'bg-[#1E4BB8]' },
  awareness_program: { dot: 'bg-[#EAA824]' },
  workshop: { dot: 'bg-[#0D8275]' },
  other: { dot: 'bg-[#94A3B8]' },
}
export const typeDot = (type: string) => (TYPE_TONE[type] ?? TYPE_TONE.other).dot

export function typeVars(type: string): CSSProperties {
  const s = EVENT_TYPE_STYLES[type] ?? EVENT_TYPE_STYLES.other
  return { '--tb': s.pillBg, '--tf': s.pillText, '--td': s.dot } as CSSProperties
}
/** Background + text from typeVars, recoloured in dark mode. */
export const TONED = 'bg-[var(--tb)] text-[var(--tf)] [.hmm-dark_&]:bg-[color-mix(in_srgb,var(--td)_24%,transparent)] [.hmm-dark_&]:text-[#E2E8F0]'

export function TypePill({ type, description }: { type: string; description?: string | null }) {
  return (
    <span style={typeVars(type)} className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold ${TONED}`}>
      <i aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full bg-[var(--td)]" />
      <span className="truncate">{eventTypeLabel(type, description)}</span>
    </span>
  )
}

// ── Dates (Sri Lanka time) ──────────────────────────────────────────────────
const T: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
export const timeOf = (iso: string) => formatOrgTime(iso, T)
export const timeRange = (start: string, end: string | null) => (end ? `${timeOf(start)} – ${timeOf(end)}` : timeOf(start))
export const shortDate = (iso: string) => formatOrgDate(iso, { day: 'numeric', month: 'short', year: 'numeric' })
export const longDate = (iso: string) => formatOrgDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** Month + day tile, e.g. NOV / 5; the top border takes the type colour when given. */
export function DateTile({ iso, type, size = 'md' }: { iso: string; type?: string; size?: 'md' | 'lg' }) {
  const lg = size === 'lg'
  return (
    <span
      aria-hidden="true"
      style={type ? typeVars(type) : undefined}
      className={`flex flex-none flex-col items-center justify-center rounded-xl border border-hmm-line bg-hmm-surface leading-[1.1] ${lg ? 'h-12 w-12 border-t-4 border-t-[var(--td)]' : 'h-[50px] w-12'}`}
    >
      <small className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#1E4BB8] [.hmm-dark_&]:text-[#9DB7F5]">{formatOrgDate(iso, { month: 'short' })}</small>
      <b className="font-[family-name:var(--font-jakarta)] text-[19px] font-extrabold text-hmm-ink">{formatOrgDate(iso, { day: 'numeric' })}</b>
    </span>
  )
}
