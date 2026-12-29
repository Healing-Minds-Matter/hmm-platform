'use client'

// The Champion design's side panel and its parts (Design/champion-portal-v2/
// pages/gatekeepers.html: .modal.sheet, .nsa, .fld, .ro, .lseg, .chk, .cnote),
// used by the Gatekeeper forms (redesign step 4b). The panel is the shared
// ModalOverlay (focus moves in, Tab stays inside, Esc closes, focus goes back
// to what opened it), placed on the right at the design's 500px, frosted like
// the quick view. The same
// forms also open as a full page (/champion/gatekeepers/new etc.); there
// they sit in a card instead.

import { createContext, useContext, type ReactNode } from 'react'
import { ModalOverlay } from '@/components/modal-overlay'
import { languageOptions } from '@/lib/champion/gatekeeper-languages'
import { GATEKEEPER_FORMS_TEXT as T } from '@/lib/champion/text'

export { FOCUS, PRIMARY_BTN, SECONDARY_BTN, ERR_BTN, GHOST_ERR_BTN, LINK_BTN, LABEL, INPUT, SELECT, CHEVRON, I, Icon } from './panel-styles'
import { FOCUS, LABEL, I, Icon } from './panel-styles'


// Where the form is shown: in the side panel, or as a page of its own.
const PanelPlace = createContext<'sheet' | 'page'>('page')

// Above the Champion top bar (z-40), like the quick view; the colour is the design's scrim.
const SHEET_BACKDROP = 'z-[60] bg-hmm-scrim items-stretch! justify-end! p-0! overflow-hidden!'

/** Opens `children` (a <Panel>) as the design's side panel. */
export function ChampionSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <ModalOverlay onClose={onClose} maxWidth={500} backdropClassName={SHEET_BACKDROP}>
      <PanelPlace.Provider value="sheet">{children}</PanelPlace.Provider>
    </ModalOverlay>
  )
}

/** The same form as a page of its own (the address opened directly). */
export function PanelPage({ children }: { children: ReactNode }) {
  return (
    <div data-hmm-page className="mx-auto w-full max-w-[648px] px-6 pb-12 pt-7 max-[641px]:px-4">
      <PanelPlace.Provider value="page">{children}</PanelPlace.Provider>
    </div>
  )
}

/** The panel: header, then a scrolling body and a footer. */
export function Panel({ children }: { children: ReactNode }) {
  const place = useContext(PanelPlace)
  return (
    <div
      className={`flex flex-col overflow-hidden bg-hmm-glass-strong font-[family-name:var(--font-inter)] text-[14px] leading-normal text-hmm-ink shadow-[var(--hmm-shadow-lg)] backdrop-blur-[18px] backdrop-saturate-150 ${
        place === 'sheet'
          ? 'h-full border-l border-hmm-glass-line animate-[hmm-sheet-in_.28s_cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none'
          : 'rounded-[20px] border border-hmm-glass-line'
      }`}
    >
      {children}
    </div>
  )
}

export function PanelHead({ badge, round, off, title, sub, extra, onClose }: {
  /** An icon, or the person's initials. */
  badge: ReactNode
  /** Round, for a person's initials. */
  round?: boolean
  /** Greyed, for someone inactive. */
  off?: boolean
  title: string
  sub: ReactNode
  extra?: ReactNode
  onClose: () => void
}) {
  // As a page of its own, this is the page's main heading.
  const Title = useContext(PanelPlace) === 'page' ? 'h1' : 'h2'
  return (
    <div className="flex flex-none items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-[641px]:px-4">
      <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center text-[15px] font-bold ${round ? 'rounded-full' : 'rounded-[13px]'} ${off ? 'bg-hmm-none-soft text-hmm-none' : 'bg-hmm-amber-tint text-hmm-amber-ink'}`}>
        {badge}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Title className="m-0 font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink [overflow-wrap:anywhere]">{title}</Title>
        <span className="text-[12.5px] text-hmm-muted [overflow-wrap:anywhere]">{sub}</span>
        {extra && <span className="mt-1.5">{extra}</span>}
      </div>
      <button type="button" onClick={onClose} aria-label={T.close} className={`grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle ${FOCUS}`}>
        <Icon className="h-[19px] w-[19px]">{I.x}</Icon>
      </button>
    </div>
  )
}

export const BODY = 'flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-[641px]:px-4'

/** The buttons at the bottom; `required` adds the "* Required" note. */
export function PanelFoot({ required, children }: { required?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-none flex-wrap items-center justify-end gap-2.5 border-t border-hmm-line px-6 py-4 max-[641px]:px-4 max-[641px]:[&>button]:min-h-[42px] max-[641px]:[&>button]:flex-[1_1_auto]">
      {required && <span className="flex-1 text-[12px] text-hmm-muted max-[641px]:hidden">{T.required}</span>}
      {children}
    </div>
  )
}

/** A titled group of fields on a soft card. */
export function Section({ id, title, children }: { id?: string; title?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={title ? id : undefined} className="m-0">
      {title && (
        <h3 id={id} className="m-0 mb-2 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase leading-normal tracking-[0.08em]! text-hmm-muted">{title}</h3>
      )}
      <div className="grid min-w-0 gap-3.5 rounded-hmm-lg border border-hmm-glass-line bg-hmm-hover p-4">{children}</div>
    </section>
  )
}

export function Required() {
  return <span aria-hidden="true" className="text-hmm-err"> *</span>
}

/** A label, the control (with an optional icon in front), its error and help. */
export function Field({ id, label, required, icon, children, after }: {
  id: string
  label: string
  required?: boolean
  icon?: ReactNode
  children: ReactNode
  /** The field's error and help lines. */
  after?: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>{label}{required && <Required />}</label>
      <div className={`relative flex items-center ${icon ? '[&>input]:pl-[38px] [&>select]:pl-[38px]' : ''}`}>
        {icon && <Icon className="pointer-events-none absolute left-3 h-4 w-4 text-hmm-muted">{icon}</Icon>}
        {children}
      </div>
      {after}
    </div>
  )
}

export const HELP = 'm-0 text-[12px] text-hmm-muted'
export const FIELD_ERROR = 'mt-0! text-hmm-err!'

/** A value shown but not changed here (the design's dashed box). */
export function ReadOnly({ icon = I.lock, value, tag }: { icon?: ReactNode; value: ReactNode; tag?: string }) {
  return (
    <div className="flex h-[42px] min-w-0 items-center gap-2.5 rounded-xl border border-dashed border-hmm-line-strong bg-hmm-subtle px-3 text-[14px] text-hmm-ink-2">
      <Icon className="h-[15px] w-[15px] text-hmm-muted">{icon}</Icon>
      <span className="min-w-0 truncate">{value}</span>
      {tag && <span className="ml-auto flex-none rounded-full border border-hmm-line bg-hmm-surface px-2 py-px text-[11.5px] font-semibold text-hmm-muted">{tag}</span>}
    </div>
  )
}

const LANGUAGE_COLUMNS = ['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3']

/** Preferred Language: the choices side by side (same field and values as the old list). */
export function LanguagePick({ legend, value }: { legend: string; value: string }) {
  const options = languageOptions(value)
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
      <legend className={`${LABEL} mb-1.5 p-0`}>{legend}</legend>
      <div className={`grid gap-1.5 ${LANGUAGE_COLUMNS[options.length]}`}>
        {options.map(code => (
          <label key={code} className="relative cursor-pointer">
            <input type="radio" name="preferred_language" value={code} defaultChecked={code === value} className="peer absolute opacity-0" />
            <span className="grid h-[42px] place-items-center rounded-xl border border-hmm-line-strong bg-hmm-surface px-1.5 text-center text-[13px] font-medium leading-tight text-hmm-ink-2 transition-colors peer-checked:border-hmm-amber peer-checked:font-semibold peer-checked:text-hmm-ink peer-checked:shadow-[0_0_0_3px_var(--hmm-amber-tint)] peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-hmm-focus">
              {T.languages[code]}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A ticked-or-not choice on its own card. */
export function Tick({ name, label, help }: { name: string; label: string; help?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-hmm-lg border border-hmm-glass-line bg-hmm-hover px-4 py-3.5">
      <input type="checkbox" name={name} defaultChecked className="mt-px h-[18px] w-[18px] flex-none accent-hmm-amber" />
      <span className="flex min-w-0 flex-col gap-0.5 text-[13px]">
        <b className="font-semibold text-hmm-ink">{label}</b>
        {help && <small className="text-[12px] text-hmm-muted">{help}</small>}
      </span>
    </label>
  )
}

const NOTE_TONE = {
  info: ['bg-hmm-navy-soft text-hmm-ink', 'text-hmm-navy', I.info],
  ok: ['bg-hmm-ok-soft text-hmm-ink', 'text-hmm-ok', I.checkCircle],
  warn: ['bg-hmm-warn-soft text-hmm-ink', 'text-hmm-warn', I.warn],
  err: ['bg-hmm-err-soft text-hmm-err font-medium', 'text-hmm-err', I.warn],
} as const

/** A short message in a tinted box (the design's .cnote). */
export function Note({ tone = 'info', role, children }: { tone?: keyof typeof NOTE_TONE; role?: 'alert' | 'status'; children: ReactNode }) {
  const [box, icon, path] = NOTE_TONE[tone]
  return (
    <div role={role} className={`flex items-start gap-2.5 rounded-xl px-3.5 py-[11px] text-[13px] leading-normal ${box}`}>
      <Icon className={`mt-px h-[17px] w-[17px] ${icon}`}>{path}</Icon>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
    </div>
  )
}
