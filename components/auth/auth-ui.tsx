// Shared pieces of the redesigned sign-in pages (HMM-319): text styles, the
// amber button, message boxes and the round icon above a heading.
import type { ReactNode } from 'react'
import { HI, Icon } from '@/components/hmm/ui'
import s from './auth.module.css'

// `outline-solid` is needed next to the width: `outline-none` also sets the
// outline style to none, which would hide the ring (HMM-486).
export const RING = 'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'

// The `!`s beat the plain `h1 { … }` rule in app/globals.css.
export const HEADING = 'text-center font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.2] tracking-[-0.01em]! text-hmm-ink'
export const INTRO = 'text-center text-[14px] leading-[1.55] text-hmm-ink-2'
export const LABEL = 'text-[13px] font-semibold text-hmm-ink'
export const LINK = `rounded-sm text-[13px] font-semibold text-hmm-link hover:underline ${RING}`
// 16px text: anything smaller makes iPhones zoom the page when the box is tapped.
export const INPUT = 'h-12 w-full rounded-[14px] border border-hmm-line-strong bg-transparent pl-[42px] pr-4 text-[16px] text-hmm-ink outline-none transition-colors placeholder:text-[14px] placeholder:text-hmm-placeholder focus:border-hmm-amber focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus aria-invalid:border-hmm-err aria-invalid:bg-hmm-err-soft'
export const PRIMARY = `flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-hmm-amber px-5 text-[15px] font-bold text-hmm-on-amber shadow-[0_14px_28px_-14px_rgba(244,172,30,.9)] transition-colors hover:bg-hmm-amber-hover disabled:cursor-progress disabled:opacity-75 ${RING}`
export const ICON_BUTTON = `grid h-10 w-10 flex-none cursor-pointer place-items-center rounded-xl border border-hmm-line bg-hmm-subtle text-hmm-ink-2 transition-colors hover:text-hmm-ink ${RING}`

export const AI = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M17 6l3 3M14 9l2 2" /></>,
  shield: <><path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" /><path d="m9 12 2 2 4-4.5" /></>,
  phone: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>,
  back: <path d="m15 18-6-6 6-6" />,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.3 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.3-1" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  pause: <path d="M9 5v14M15 5v14" />,
  play: <path d="m8 5 11 7-11 7z" />,
}

/** The button's own words, with a small spinner while it is working. */
export function ButtonLabel({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <>
      {busy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-hmm-on-amber/30 border-t-hmm-on-amber motion-reduce:animate-none" />}
      {children}
    </>
  )
}

/** Rounded square icon above a heading. */
export function Badge({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'ok' | 'err' }) {
  const colour = tone === 'ok' ? 'text-hmm-ok' : tone === 'err' ? 'text-hmm-err' : 'text-hmm-amber-ink'
  return (
    <span className={`mx-auto grid h-[52px] w-[52px] flex-none place-items-center rounded-2xl border border-hmm-line bg-hmm-subtle text-[15px] font-bold ${colour}`}>
      {children}
    </span>
  )
}

/** Message box. The words stay in the main text colour so they pass 4.5:1 on the tint. */
export function Notice({ tone, alert, children }: { tone: 'ok' | 'warn' | 'err' | 'info'; alert?: boolean; children: ReactNode }) {
  const [box, icon] = {
    ok: ['bg-hmm-ok-soft', 'text-hmm-ok'],
    warn: ['bg-hmm-warn-soft', 'text-hmm-warn'],
    err: ['bg-hmm-err-soft', 'text-hmm-err'],
    info: ['bg-hmm-subtle', 'text-hmm-ink-2'],
  }[tone]
  return (
    <div role={alert ? 'alert' : undefined} className={`flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px] leading-normal text-hmm-ink ${box}`}>
      <Icon className={`mt-px h-4 w-4 flex-none ${icon}`}>{tone === 'ok' ? HI.check : tone === 'info' ? HI.info : HI.warn}</Icon>
      <span className="min-w-0 whitespace-pre-line">{children}</span>
    </div>
  )
}

/** A text box with an icon on the left and, for passwords, a show/hide button on the right. */
export function FieldBox({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className={`relative flex items-center rounded-[14px] ${s.field}`}>
      <Icon className="pointer-events-none absolute left-3.5 h-4 w-4 text-hmm-ink-2">{icon}</Icon>
      {children}
    </div>
  )
}

export function EyeButton({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? 'Hide password' : 'Show password'}
      className={`absolute right-2 grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-hmm-ink-2 hover:text-hmm-ink ${RING}`}
    >
      <Icon className="h-[17px] w-[17px]">{shown ? AI.eyeOff : AI.eye}</Icon>
    </button>
  )
}

/** The outcome of a link from an email: icon, heading, one paragraph and an optional button. */
export function ResultView({ tone, badge, title, body, children }: {
  tone: 'ok' | 'err' | 'plain'; badge?: ReactNode; title: string; body: string; children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <Badge tone={tone}>{badge ?? <Icon className="h-6 w-6">{tone === 'ok' ? HI.check : HI.warn}</Icon>}</Badge>
      <h1 className={HEADING}>{title}</h1>
      <p className={INTRO}>{body}</p>
      {children}
    </div>
  )
}
