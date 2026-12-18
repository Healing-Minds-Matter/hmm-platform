'use client'

import Image from 'next/image'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Icon } from '@/components/hmm/ui'
import { isIllustrationScreen, subscribeToIllustrationScreen } from '@/lib/auth-illustration'
import { DARK_CLASS, THEME_COOKIE, rememberCookie, type Theme } from '@/lib/theme'
import { PANEL_MESSAGE, isPaused, panelVideo } from './auth-copy'
import type { AuthLook } from './auth-look'
import { AI, ICON_BUTTON, RING } from './auth-ui'
import { ICON_BUTTON as CHAMPION_ICON_BUTTON } from './champion-auth-ui'
import s from './auth.module.css'
import c from './champion-auth.module.css'

// The frame's classes in each design; the structure is the same.
const FRAME: Record<AuthLook, Record<'page' | 'grid' | 'form' | 'button' | 'footLink' | 'panel' | 'brand' | 'pause', string>> = {
  default: {
    page: `lg:p-[18px] ${s.frame}`,
    grid: 'min-h-dvh w-full max-w-[1440px] grid-cols-1 grid-rows-[auto_1fr] gap-2.5 border-hmm-line bg-hmm-surface p-2.5 lg:min-h-[min(calc(100dvh-36px),820px)] lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)] lg:grid-rows-1 lg:rounded-[32px] lg:border lg:shadow-hmm-lg',
    form: 'overflow-hidden rounded-3xl px-4 pb-5 pt-4 sm:px-7',
    button: ICON_BUTTON,
    footLink: 'text-hmm-ink',
    panel: s.panel,
    brand: 'bg-hmm-glass-strong py-2 pl-2 pr-4 text-[13.5px] font-semibold text-hmm-ink backdrop-blur lg:left-8 lg:top-8',
    pause: `bg-hmm-glass-strong! lg:bottom-5 lg:right-5 lg:top-auto ${ICON_BUTTON}`,
  },
  champion: {
    page: `p-[18px] max-[561px]:p-0 ${c.frame}`,
    grid: `min-h-[calc(100dvh-36px)] w-full max-w-[1440px] grid-cols-1 grid-rows-[auto_1fr] gap-2.5 rounded-[32px] border border-hmm-line bg-hmm-surface p-2.5 max-[561px]:min-h-dvh max-[561px]:border-0 lg:min-h-[min(calc(100dvh-36px),784px)] lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)] lg:grid-rows-1 ${c.shell}`,
    form: 'rounded-3xl px-7 pb-[18px] pt-4 max-[561px]:px-4',
    button: CHAMPION_ICON_BUTTON,
    footLink: c.footLink,
    panel: c.panel,
    brand: `py-2 pl-[9px] pr-4 text-[13.5px] font-semibold text-hmm-ink backdrop-blur lg:left-9 lg:top-8 ${c.brand}`,
    pause: `lg:bottom-5 lg:right-5 lg:top-auto ${CHAMPION_ICON_BUTTON}`,
  },
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
function subscribeToReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** The calm moving panel. Below `lg` it is a short strip with the soft shapes only: phones never download the video. */
function CalmPanel({ theme, look }: { theme: Theme; look: AuthLook }) {
  const f = FRAME[look]
  const video = useRef<HTMLVideoElement>(null)
  const wide = useSyncExternalStore(subscribeToIllustrationScreen, () => isIllustrationScreen(), () => false)
  const reduced = useSyncExternalStore(subscribeToReducedMotion, () => window.matchMedia(REDUCED_MOTION).matches, () => false)
  const [choice, setChoice] = useState<boolean | null>(null)
  const paused = isPaused(choice, reduced)

  useEffect(() => {
    if (!video.current) return
    if (paused) video.current.pause()
    else video.current.play().catch(() => { /* the browser blocked it: the still picture stays */ })
  }, [paused, theme, wide])

  return (
    <aside
      aria-label="Healing Minds Matter"
      className={`relative order-first min-h-[78px] overflow-hidden rounded-3xl border border-hmm-line lg:order-last ${f.panel} ${paused ? s.paused : ''}`}
    >
      {wide && <video ref={video} key={theme} src={panelVideo(theme)} muted loop playsInline aria-hidden="true" className={s.video} />}
      <div aria-hidden="true" className={`${s.orb} ${s.orbAmber}`} />
      <div aria-hidden="true" className={`${s.orb} ${s.orbTeal}`} />
      <p className="sr-only">{PANEL_MESSAGE}</p>
      <span className={`absolute left-4 top-4 inline-flex items-center gap-2.5 rounded-full border border-hmm-line ${f.brand}`}>
        <Image src="/logo-mark.png" alt="" width={28} height={28} className="h-7 w-7 rounded-lg" />
        Healing Minds Matter
      </span>
      <button
        type="button"
        onClick={() => setChoice(!paused)}
        aria-label={paused ? 'Play animation' : 'Pause animation'}
        className={`absolute right-4 top-[19px] ${f.pause}`}
      >
        <Icon className="h-[17px] w-[17px]">{paused ? AI.play : AI.pause}</Icon>
      </button>
    </aside>
  )
}

export function AuthShell({ look = 'default', initialTheme, supportEmail, children }: {
  look?: AuthLook
  initialTheme: Theme
  supportEmail: string | null
  children: ReactNode
}) {
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.classList.toggle(DARK_CLASS, next === 'dark')
    rememberCookie(THEME_COOKIE, next)
    setTheme(next)
  }

  const f = FRAME[look]

  return (
    <div className={`hmm-chrome flex min-h-dvh flex-1 items-center justify-center font-[family-name:var(--font-inter)] ${f.page}`}>
      <div className={`grid ${f.grid}`}>
        <main className={`flex min-w-0 flex-col ${f.form} ${s.form}`}>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className={f.button}
            >
              <Icon className="h-[17px] w-[17px]">{theme === 'dark' ? AI.sun : AI.moon}</Icon>
            </button>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center py-4">
            <div className="w-full max-w-[360px]">{children}</div>
          </div>
          <p className="text-center text-[12px] leading-[1.6] text-hmm-ink-2">
            Accounts are created by your administrator.
            {supportEmail && (
              <>
                <br />
                Need help?{' '}
                <a href={`mailto:${supportEmail}`} className={`rounded-sm font-semibold ${f.footLink} underline underline-offset-2 ${RING}`}>Contact support</a>
              </>
            )}
          </p>
        </main>
        <CalmPanel theme={theme} look={look} />
      </div>
    </div>
  )
}
