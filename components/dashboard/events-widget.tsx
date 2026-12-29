'use client'

// Story 2.1 #5: upcoming events (not cancelled) for active clubs or open to
// all, with its own range (Next 30 days by default), independent of the other
// widgets; All upcoming by default (lib/dashboard-events.ts). Portal redesign (Nov 2026) look; each event opens its details on
// the Events page.

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { getUpcomingEvents } from '@/actions/dashboard'
import type { EventsData } from '@/actions/dashboard'
import { DEFAULT_EVENTS_FILTER, EVENTS_FILTERS, type EventsFilter } from '@/lib/dashboard-events'
import { CERTIFICATION_PROGRAMME_EVENT, EVENT_TYPE_STYLES, eventTypeLabel } from '@/app/(dashboard)/super-admin/events/event-type'
import { formatOrgDate, formatOrgTime, isoToOrgDateTime } from '@/lib/org-date'
import { LoadError } from '@/components/load-error'

// Short pill text per event type, for this compact list.
const SHORT_LABEL: Record<string, string> = {
  [CERTIFICATION_PROGRAMME_EVENT]: 'Certification',
  awareness_program: 'Awareness',
  workshop: 'Workshop',
}
const PILL_TONE: Record<string, string> = {
  [CERTIFICATION_PROGRAMME_EVENT]: 'bg-hmm-navy-soft text-hmm-navy',
  awareness_program: 'bg-hmm-amber-tint text-hmm-amber-ink',
  workshop: 'bg-hmm-ok-soft text-hmm-ok',
}

/** The Events page at this event's month, with its details open. */
function eventHref(ev: EventsData['events'][number]): string {
  const [year, month] = isoToOrgDateTime(ev.starts_at).date.split('-')
  return `/super-admin/events?${new URLSearchParams({ view: 'month', year, month: String(Number(month)), event: ev.id })}`
}

function EventRow({ ev }: { ev: EventsData['events'][number] }) {
  // Shown in Sri Lanka time (see lib/org-date.ts).
  const mon = formatOrgDate(ev.starts_at, { month: 'short' }, 'en-GB')
  const day = formatOrgDate(ev.starts_at, { day: '2-digit' }, 'en-GB')
  const time = formatOrgTime(ev.starts_at, { hour: 'numeric', minute: '2-digit' }, 'en-GB')
  const label = ev.type === 'other' ? eventTypeLabel(ev.type, ev.type_description) : SHORT_LABEL[ev.type] ?? (EVENT_TYPE_STYLES[ev.type] ?? EVENT_TYPE_STYLES.other).label

  return (
    <li className="border-hmm-line [&+&]:border-t">
      <Link
        href={eventHref(ev)}
        className="group -mx-2 flex items-center gap-3 rounded-[10px] px-2 py-[11px] transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
      >
        <span className="flex h-[46px] w-[42px] flex-none flex-col items-center justify-center rounded-[10px] bg-hmm-amber-tint leading-[1.05] transition-transform group-hover:scale-105">
          <small className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-hmm-muted">{mon}</small>
          <b className="font-[family-name:var(--font-jakarta)] text-[17px] font-extrabold text-hmm-amber-ink">{day}</b>
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[13.5px] font-semibold text-hmm-ink">{ev.title}</b>
          <span className="block truncate text-[12px] text-hmm-muted">{ev.club_name} · {time}</span>
        </span>
        <span className={`flex-none whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold ${PILL_TONE[ev.type] ?? 'bg-hmm-subtle text-hmm-ink-2'}`}>
          {label}
        </span>
      </Link>
    </li>
  )
}

/** `initialData`: null when it couldn't be read (HMM-631); so is a later range. */
export function EventsWidget({ initialData }: { initialData: EventsData | null }) {
  const [filter, setFilter] = useState<EventsFilter>(DEFAULT_EVENTS_FILTER)
  const [data, setData] = useState(initialData)
  const [isPending, startTransition] = useTransition()

  const setAndFetch = (next: EventsFilter) => {
    if (next === filter) return
    setFilter(next)
    startTransition(async () => {
      setData(await getUpcomingEvents(next))
    })
  }
  const heading = EVENTS_FILTERS.find(f => f.id === filter)?.heading ?? ''
  const shown = data?.events.length ?? 0

  return (
    <article className="hmm-card hmm-rise flex h-full min-w-0 flex-col px-[22px] py-5 max-sm:p-[18px]" style={{ '--d': '540ms' } as React.CSSProperties}>
      <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-[1_1_160px]">
          <h2 className="font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">Upcoming events</h2>
          <p className="mt-0.5 text-[12.5px] text-hmm-muted" aria-live="polite">
            {heading}{data && data.total > shown ? ` · ${shown} of ${data.total} shown` : ''}
          </p>
        </div>
        <div role="group" aria-label="Events range" className="inline-flex max-w-full flex-wrap gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]">
          {EVENTS_FILTERS.map(f => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setAndFetch(f.id)}
              disabled={isPending}
              className={`whitespace-nowrap rounded-[7px] px-2.5 py-[5px] text-[12.5px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus disabled:cursor-progress ${
                filter === f.id ? 'bg-hmm-glass-strong font-semibold text-hmm-ink shadow-hmm' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
              }`}
            >
              {f.button}
            </button>
          ))}
        </div>
      </div>

      <div className={`flex flex-1 flex-col transition-opacity ${isPending ? 'opacity-50' : ''}`}>
        {!data ? (
          <LoadError className="flex-1 justify-center py-6" />
        ) : shown === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-3 py-6 text-center">
            <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
            </span>
            <b className="text-[14px] font-semibold text-hmm-ink">No events scheduled</b>
            <p className="max-w-[30ch] text-[12.5px] text-hmm-muted">Nothing is planned for this period.</p>
          </div>
        ) : (
          <ul className="flex flex-col">
            {data.events.map(ev => <EventRow key={ev.id} ev={ev} />)}
          </ul>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap justify-between gap-3 border-t border-hmm-line pt-3 text-[12.5px] text-hmm-muted">
        <span>{data && <><b className="font-semibold text-hmm-ink">{data.total}</b> event{data.total !== 1 ? 's' : ''} in this period</>}</span>
        <Link href="/super-admin/events" className="rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
          View calendar →
        </Link>
      </div>
    </article>
  )
}
