// Empty, loading and error states for the redesigned lists (portal redesign,
// Dec 2026, HMM-467). Same look as the "No clubs match your filters" box on
// the Clubs page. Put them inside a ListCard (or any hmm-card). Work in server
// and client components; ErrorState's retry button needs a client parent.

import type { ReactNode } from 'react'
import { BTN_SECONDARY, HI, Icon } from './ui'

export function EmptyState({ icon = HI.inbox, title, text, action }: {
  /** SVG paths for the icon (see HI in ./ui). */
  icon?: ReactNode
  /** e.g. "No events match your filters". */
  title: string
  /** What to do next, e.g. "Try a different name or clear the filters." */
  text?: string
  /** A button or link, e.g. Clear filters or Create event. */
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-muted">
      <div aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{icon}</Icon></div>
      <b className="text-[14px] text-hmm-ink">{title}</b>
      {text && <p className="max-w-[34ch] text-[12.5px]">{text}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

/**
 * Placeholder rows while a list loads. Screen readers hear `label` once; the
 * grey bars are hidden from them and stop pulsing for reduced motion.
 */
export function LoadingState({ label = 'Loading…', rows = 5 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex items-center gap-3 border-b border-hmm-line px-[18px] py-3.5 last:border-b-0 max-sm:px-4">
          <span className="h-8 w-8 flex-none animate-pulse rounded-full bg-hmm-subtle motion-reduce:animate-none" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="h-3 animate-pulse rounded bg-hmm-subtle motion-reduce:animate-none" style={{ width: `${60 - (i % 3) * 12}%` }} />
            <span className="h-2.5 w-1/3 animate-pulse rounded bg-hmm-subtle motion-reduce:animate-none" />
          </span>
        </div>
      ))}
    </div>
  )
}

/** Something went wrong loading the list. Announced straight away to screen readers. */
export function ErrorState({ title = 'We couldn’t load this list', text = 'Please try again. If it keeps happening, contact support.', onRetry }: {
  title?: string
  text?: string
  /** Shows a "Try again" button. */
  onRetry?: () => void
}) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-ink-2">
      <div aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-err-soft text-hmm-err"><Icon className="h-5 w-5">{HI.warn}</Icon></div>
      <b className="text-[14px] text-hmm-ink">{title}</b>
      <p className="max-w-[40ch] text-[12.5px]">{text}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className={`${BTN_SECONDARY} mt-1`}>
          <Icon className="h-4 w-4">{HI.refresh}</Icon>Try again
        </button>
      )}
    </div>
  )
}
