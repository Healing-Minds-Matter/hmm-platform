// The Champion design of the shared sign-in pieces: same names and props as
// auth-ui.tsx, different look. Pages pick one set with AUTH_UI[look].
import type { ReactNode } from 'react'
import { HI, Icon } from '@/components/hmm/ui'
import { AI, RING } from './auth-ui'
import c from './champion-auth.module.css'

const alertIcon = <><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 17h.01" /></>

// The `!`s beat the plain `h1 { … }` rule in app/globals.css.
export const HEADING = 'mt-0.5 text-center font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.1] tracking-[-0.01em]! text-hmm-ink'
export const INTRO = 'text-center text-[14px] leading-normal text-hmm-ink-2'
export const LABEL = 'text-[13px] font-semibold leading-normal text-hmm-ink'
export const LINK = `rounded-sm text-[13px] font-semibold text-hmm-link hover:underline ${RING}`
// 16px here; champion-auth.module.css makes it 14px where there is a mouse.
export const INPUT = `h-11 w-full rounded-[14px] pl-[42px] pr-11 text-[16px] text-hmm-ink outline-none placeholder:text-hmm-placeholder focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus ${c.input}`
export const PRIMARY = `mt-2.5 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold text-hmm-on-amber disabled:cursor-progress disabled:opacity-75 ${RING} ${c.button}`
export const ICON_BUTTON = `grid h-10 w-10 flex-none cursor-pointer place-items-center rounded-xl border border-hmm-line bg-hmm-subtle text-hmm-ink-2 hover:text-hmm-ink ${RING}`

export function Badge({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'ok' | 'err' }) {
  const colour = tone === 'ok' ? 'text-hmm-ok' : tone === 'err' ? 'text-hmm-err' : 'text-hmm-amber-ink'
  return (
    <span className={`mx-auto grid h-[52px] w-[52px] flex-none place-items-center rounded-2xl border border-hmm-line bg-hmm-subtle ${colour}`}>
      {children}
    </span>
  )
}

/** Message box. `warn` (session expired) is a quiet grey note in this design. */
export function Notice({ tone, alert, children }: { tone: 'ok' | 'warn' | 'err' | 'info'; alert?: boolean; children: ReactNode }) {
  const look = {
    ok: 'bg-hmm-ok-soft text-[13px] text-hmm-ok',
    err: 'bg-hmm-err-soft text-[13px] text-hmm-err',
    warn: 'bg-hmm-subtle text-[12.5px] text-hmm-ink-2',
    info: 'bg-hmm-subtle text-[12.5px] text-hmm-ink-2',
  }[tone]
  const quiet = tone === 'warn' || tone === 'info'
  return (
    <div role={alert ? 'alert' : undefined} className={`flex items-start gap-2.5 rounded-xl px-3.5 py-[11px] leading-normal ${look}`}>
      <Icon className={`mt-px h-4 w-4 flex-none ${quiet ? 'text-hmm-muted' : ''}`}>{tone === 'ok' ? HI.check : alertIcon}</Icon>
      <span className="min-w-0 whitespace-pre-line">{children}</span>
    </div>
  )
}

export function FieldBox({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="relative flex items-center">
      <Icon className="pointer-events-none absolute left-3.5 z-[1] h-4 w-4 text-hmm-muted">{icon}</Icon>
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
      className={`absolute right-2.5 grid h-[30px] w-[30px] cursor-pointer place-items-center rounded-lg text-hmm-muted hover:text-hmm-ink ${RING}`}
    >
      <Icon className="h-[17px] w-[17px]">{shown ? AI.eyeOff : AI.eye}</Icon>
    </button>
  )
}

export function ResultView({ tone, badge, title, body, children }: {
  tone: 'ok' | 'err' | 'plain'; badge?: ReactNode; title: string; body: string; children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-[11px]">
      <Badge tone={tone}>{badge ?? <Icon className="h-6 w-6">{tone === 'ok' ? HI.check : alertIcon}</Icon>}</Badge>
      <h1 className={HEADING}>{title}</h1>
      <p className={INTRO}>{body}</p>
      {children}
    </div>
  )
}
