// Shared parts of the Create club and Edit club panels (portal redesign, Dec
// 2026; design: the prototype's side sheet, same look as the club quick view).
// Presentation only: field names and values are the same as before, so the
// server actions (createClubAction / updateClubAction) are unchanged.

import type { ReactNode } from 'react'
import { FieldError } from '@/components/field-error'

export const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)

export const SI = {
  x: <path d="M6 6l12 12M18 6 6 18" />,
  club: <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />,
  file: <><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5M8 13h8M8 17h5" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  map: <><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15M15 6v15" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  warn: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  download: <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />,
  userPlus: <><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6" /></>,
  refresh: <><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m10.8 12.2 8.7-8.7M18 5l2 2M15 8l2 2" /></>,
  badge: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a3 3 0 0 1 6 0v2" /></>,
}

export const BTN = 'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-[13.5px] font-semibold transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus disabled:cursor-not-allowed disabled:opacity-50'
export const BTN_PRIMARY = `${BTN} bg-hmm-amber text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] hover:bg-hmm-amber-hover`
export const BTN_SECONDARY = `${BTN} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle`

export const LABEL = 'text-[13px] font-semibold text-hmm-ink'
export const CONTROL = 'w-full rounded-xl border border-hmm-line-strong bg-hmm-surface text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:border-transparent focus:outline-2 focus:outline-hmm-focus aria-invalid:border-hmm-err aria-invalid:bg-hmm-err-soft'

/** The panel itself: header, scrolling body, footer. */
export function Sheet({ children }: { children: ReactNode }) {
  return (
    // Solid, like the quick view: a see-through panel over the dimmed page
    // looked grey in light mode, with the page showing through.
    <div className="flex h-full flex-col border-l border-hmm-line bg-hmm-surface font-[family-name:var(--font-inter)] text-hmm-ink shadow-[-24px_0_60px_-30px_rgba(2,12,27,.5)]">
      {children}
    </div>
  )
}

export function SheetHeader({ badge, badgeMuted, title, sub, extra, onClose }: {
  /** An icon or the club's initials. */
  badge: ReactNode
  badgeMuted?: boolean
  title: string
  sub: ReactNode
  extra?: ReactNode
  onClose: () => void
}) {
  return (
    <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-sm:px-4">
      <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-[13px] text-[15px] font-bold ${badgeMuted ? 'bg-hmm-subtle text-hmm-muted' : 'bg-hmm-amber-tint text-hmm-amber-ink'}`}>
        {badge}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink">{title}</h2>
        <span className="truncate text-[12.5px] text-hmm-muted">{sub}</span>
        {extra && <span className="mt-1.5">{extra}</span>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
      >
        <Icon className="h-[19px] w-[19px]">{SI.x}</Icon>
      </button>
    </div>
  )
}

/** A titled group of fields in a soft card. */
export function SheetSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="m-0 mb-2 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted">{title}</h3>
      <div className="grid gap-3.5 rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-4">{children}</div>
    </section>
  )
}

export function SheetFooter({ hint, children }: { hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-end gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4">
      <span className="flex-1 text-[12px] text-hmm-muted max-sm:hidden">{hint}</span>
      {children}
    </div>
  )
}

export function Required() {
  return <span className="text-hmm-err"> *</span>
}

/** A labelled text input or textarea, with an optional leading icon and help line. */
export function TextField({ name, label, required, icon, help, mono, type = 'text', defaultValue, placeholder, textarea, autoComplete }: {
  name: string
  label: string
  required?: boolean
  icon?: ReactNode
  help?: string
  mono?: boolean
  type?: string
  defaultValue?: string | null
  placeholder?: string
  textarea?: boolean
  autoComplete?: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={name} className={LABEL}>{label}{required && <Required />}</label>
      {textarea ? (
        <textarea id={name} name={name} rows={3} defaultValue={defaultValue ?? ''} placeholder={placeholder} className={`${CONTROL} min-h-10 resize-y px-3 py-[9px]`} />
      ) : (
        <div className="relative flex items-center">
          {icon && <Icon className="pointer-events-none absolute left-3 h-4 w-4 text-hmm-muted">{icon}</Icon>}
          <input
            id={name}
            name={name}
            type={type}
            required={required}
            defaultValue={defaultValue ?? ''}
            placeholder={placeholder}
            autoComplete={autoComplete}
            className={`${CONTROL} h-[42px] ${icon ? 'pl-[38px]' : 'pl-3'} pr-3 ${mono ? 'font-mono' : ''}`}
          />
        </div>
      )}
      <FieldError name={name} className="mt-0! text-hmm-err!" />
      {help && <small className="text-[12px] text-hmm-muted">{help}</small>}
    </div>
  )
}
