// Champion dashboard (portal redesign, step 3): the card frame, card heading
// and page header, copied from the Champion design
// (Design/champion-portal-v2/pages/dashboard.html). Champion pages only; the
// Super Admin dashboard has its own (components/dashboard/).
//
// Breakpoints follow the design: phones up to 640px, the Share column and type
// badges hidden up to 760px, events stacked up to 1080px, two figure cards per
// row up to 1180px.

import type { ReactNode } from 'react'
import { formatOrgDate } from '@/lib/org-date'
import { DASHBOARD_TEXT as T, fill } from '@/lib/champion/text'

/** A frosted card (globals.css .hmm-card) that rises in when the page loads. */
export const CARD = 'hmm-card hmm-rise flex min-w-0 flex-col px-[22px] py-5 max-[641px]:p-[18px]'

/** Text links in the design: link blue, underlined. */
export const LINK = 'rounded-[2px] text-hmm-link underline underline-offset-2 [overflow-wrap:anywhere] focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'

/** A whole list row that opens something. */
export const ROW_LINK = 'group box-border -mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-[10px] px-2 py-[11px] text-inherit no-underline transition-colors hover:bg-hmm-hover focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

/** Card title, its line underneath, and an optional button on the right. */
export function CardHead({ title, sub, right }: { title: ReactNode; sub: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2.5">
      <div className="min-w-0 flex-[1_1_160px]">
        <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! leading-normal tracking-[-0.01em]! text-hmm-ink">{title}</h2>
        <p className="mt-0.5 text-[12.5px] leading-normal text-hmm-muted">{sub}</p>
      </div>
      {right && <div className="ml-auto flex-none">{right}</div>}
    </div>
  )
}

/** A count that shows "—" when it is 0, but is still read out as 0. */
export function Count({ n, className }: { n: number; className?: string }) {
  if (n) return <span className={className}>{n.toLocaleString()}</span>
  return (
    <span className={className}>
      <span aria-hidden="true">—</span>
      <span className="sr-only">0</span>
    </span>
  )
}

/** Page header: club name with a live dot, today's date (Sri Lanka), welcome line. */
export function DashboardHeader({ clubName, name }: { clubName: string; name: string }) {
  const today = formatOrgDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, 'en-GB')
  return (
    <section className="hmm-rise flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-[1_1_320px]">
        <p className="m-0 flex flex-wrap items-center gap-2 text-[12.5px] leading-normal text-hmm-muted">
          <span className="inline-flex items-center gap-1.5 font-semibold text-hmm-ok">
            <i aria-hidden="true" className="hmm-live-dot h-[7px] w-[7px] rounded-full bg-hmm-ok" />
            {clubName || T.yourClub}
          </span>
          <span aria-hidden="true">·</span>
          <span>{today}</span>
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-inter)]! text-[30px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink [text-wrap:balance] max-[641px]:text-[26px]">
          {fill(T.welcome, { name })}
        </h1>
        <p className="my-3.5 text-[14px] leading-normal text-hmm-ink">{T.intro}</p>
      </div>
    </section>
  )
}
