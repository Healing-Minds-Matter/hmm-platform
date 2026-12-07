// Page frame, header and figure cards for the redesigned pages (portal
// redesign, Dec 2026, HMM-467). Same look as the Clubs, Champions and
// Gatekeepers pages. Works in server and client components.
//
//   <HmmPage>
//     <PageHeader section="Outreach" title="Events" intro="…" actions={<NewEventButton />} />
//     <FigureRow label="Event figures">
//       <FigureCard icon={…} label="This month" delay={40}><Figure value="12" unit="events" /><FigureNote>3 this week</FigureNote></FigureCard>
//     </FigureRow>
//     <ListCard label="Event list">…toolbar, list…</ListCard>
//   </HmmPage>

import type { CSSProperties, ReactNode } from 'react'
import { Icon } from './ui'

/**
 * The page's outer box. data-hmm-page tells the portal frame this page is
 * redesigned, so the portal background shows through (app/globals.css).
 */
export function HmmPage({ children }: { children: ReactNode }) {
  return <div data-hmm-page className="flex min-w-0 flex-col gap-5 p-6 max-sm:p-4">{children}</div>
}

export function PageHeader({ section, title, intro, actions }: {
  /** The sidebar group the page sits in, e.g. "Outreach". */
  section?: string
  /** The page's one h1. */
  title: string
  intro?: ReactNode
  /** Buttons on the right; on phones they share a full-width row. */
  actions?: ReactNode
}) {
  return (
    <section className="hmm-rise flex flex-wrap items-end gap-4">
      <div className="min-w-0">
        {section && <p className="text-[12.5px] text-hmm-muted">{section}</p>}
        <h1 className="mt-1 break-words font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink sm:text-[30px]">{title}</h1>
        {intro && <p className="mt-1 max-w-[64ch] text-[13.5px] text-hmm-ink-2">{intro}</p>}
      </div>
      {actions && <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full max-sm:[&>*]:flex-1">{actions}</div>}
    </section>
  )
}

/** A row of figure cards: as many columns as fit, one per row on phones. */
export function FigureRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4 max-sm:grid-cols-1">
      {children}
    </section>
  )
}

export function FigureCard({ icon, label, delay = 0, children }: {
  /** SVG paths for the 24×24 icon (see HI in ./ui). */
  icon: ReactNode
  label: string
  /** Entry animation delay in ms, so a row of cards rises one after another. */
  delay?: number
  /** Figure, FigureNote, and optionally something on the right (e.g. a gauge). */
  children: ReactNode
}) {
  return (
    <article className="hmm-card hmm-rise flex min-w-0 flex-col p-2" style={{ '--d': `${delay}ms` } as CSSProperties}>
      <h2 className="flex items-center gap-2 px-2.5 pb-3 pt-2.5 font-[family-name:var(--font-inter)]! text-[13.5px] font-semibold! tracking-normal! text-hmm-ink">
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink"><Icon>{icon}</Icon></span>
        {label}
      </h2>
      <div className="grid min-h-[116px] flex-1 grid-cols-[minmax(0,1fr)_auto] content-end gap-x-3 gap-y-2.5 rounded-[14px] border border-hmm-line bg-hmm-inset p-4">
        {children}
      </div>
    </article>
  )
}

/** The big number on a figure card. Use "–" as the value when there is no data. */
export function Figure({ value, unit }: { value: string | number; unit?: string }) {
  return (
    <p className="col-start-1 flex items-baseline gap-1.5 whitespace-nowrap font-[family-name:var(--font-jakarta)] text-[32px] font-extrabold leading-none tracking-[-0.02em] text-hmm-ink tabular-nums">
      {value}
      {unit && <small className="font-[family-name:var(--font-inter)] text-[13px] font-medium tracking-normal text-hmm-muted">{unit}</small>}
    </p>
  )
}

/** The small line under the number. */
export function FigureNote({ children }: { children: ReactNode }) {
  return <p className="col-span-2 min-w-0 truncate text-[12.5px] text-hmm-muted">{children}</p>
}

/** The card that holds a page's list: toolbar, tabs, table and pager go inside. */
export function ListCard({ label, delay = 80, children }: { label: string; delay?: number; children: ReactNode }) {
  return (
    <section aria-label={label} className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': `${delay}ms` } as CSSProperties}>
      {children}
    </section>
  )
}
