// HMM-631: what a dashboard card, figure or list shows when the database read
// behind it failed, instead of 0 or "nothing yet" (lib/load-error.ts). Uses
// the theme's error colours, so it reads in light and dark mode. Works in
// server and client components.

import type { CSSProperties } from 'react'
import { HI, Icon } from '@/components/hmm/ui'
import { ErrorState } from '@/components/hmm/list-states'
import { LOAD_ERROR_TEXT } from '@/lib/load-error'

/** In place of a figure or a card's list. */
export function LoadError({ className = '' }: { className?: string }) {
  return (
    <p className={`m-0 flex items-center gap-2 text-[13px] leading-normal text-hmm-ink-2 ${className}`}>
      <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-err-soft text-hmm-err">
        <Icon className="h-4 w-4">{HI.warn}</Icon>
      </span>
      {LOAD_ERROR_TEXT}
    </p>
  )
}

/** A whole dashboard card that couldn't be loaded: its title, then the message. */
export function LoadErrorCard({ title, sub, delay = 0, className = '' }: { title: string; sub?: string; delay?: number; className?: string }) {
  return (
    <article className={`hmm-card hmm-rise flex min-w-0 flex-col px-[22px] py-5 max-sm:p-[18px] ${className}`} style={{ '--d': `${delay}ms` } as CSSProperties}>
      <div className="mb-4">
        <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! leading-normal tracking-[-0.01em]! text-hmm-ink">{title}</h2>
        {sub && <p className="mt-0.5 text-[12.5px] leading-normal text-hmm-muted">{sub}</p>}
      </div>
      <LoadError className="py-6" />
    </article>
  )
}

/** In a list, in place of its "nothing yet" message. `onRetry` needs a client parent. */
export function LoadErrorState({ onRetry }: { onRetry?: () => void }) {
  return <ErrorState title="Couldn’t load this." text="Please refresh." onRetry={onRetry} />
}
