'use client'

// Champion Events page (Champion redesign 10), copied from the Super Admin
// Events page (super-admin/events/sa-events-page.tsx) and the prototype:
// header with the next-30-days count, a note on what Champions may change, a
// calendar card (search, type and club filters; Month · Week · Quarter · Year
// · List) and a right-hand column (Coming up, event types). The view, period
// and filters are in the web address (router.replace, no scroll). Opening an
// event, the event panel and Schedule New Event work exactly as before (the
// panel and the New / Edit sheet: event-details.tsx, event-sheet.tsx).

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { ListToolbar, FilterChips, SegmentedFilter, type FilterChip } from '@/components/hmm/list-toolbar'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { PageHeader } from '@/components/hmm/page-header'
import { EmptyState } from '@/components/hmm/list-states'
import { LoadErrorState } from '@/components/load-error'
import { EYEBROW } from '@/components/hmm/ui'
import { ScrollTable } from '@/components/scroll-table'
import { formatOrgDate, toOrgWallClock } from '@/lib/org-date'
import type { CalendarView } from '@/app/(dashboard)/super-admin/events/date-grid'
import { MONTH_NAMES, dayKey, gridDays, monthGridRange, quarterOf, quarterStartMonth, weekRange } from '@/app/(dashboard)/super-admin/events/date-grid'
import { EVENT_TYPE_OPTIONS } from '@/app/(dashboard)/super-admin/events/event-type'
// The event panel is unchanged here (restyled in task 11).
import type { Registrant } from '@/app/(dashboard)/super-admin/events/event-detail-panel'
import { ChampionEventDetails } from './event-details'
import {
  BASE_PATH, VIEW_LABEL, VIEW_ORDER, calendarHref, countLabel, dayPills, eventsByDay, hasFilters, inMonth, isPast, stepDate,
  typeMix, typeMixText, type CalendarState, type HrefOverrides,
} from './events-view'
import { DateTile, EV_ICON, ICON_BTN, PRIMARY, RING, RING_FIX, SECONDARY, Svg, TONED, TypePill, timeOf, timeRange, typeDot, typeVars } from './events-parts'

export interface ChampionEvent {
  id: string
  title: string
  type: string
  type_description?: string | null
  starts_at: string
  ends_at: string | null
  venue: string
  description: string | null
  max_participants: number | null
  facilitator: string | null
  virtual_link: string | null
  created_by: string
  is_all_clubs?: boolean | null
  /** "All clubs", or the event's club names joined. */
  club_name: string
}

/** As before: can_manage decides Edit / Cancel; registrants are people from the Champion's own club. */
export type ChampionSelectedEvent = ChampionEvent & { can_manage: boolean; registrants: Registrant[]; registrantsScope: 'own_club' }

type Href = (o?: HrefOverrides) => string

export function ChampionEventsPage({ state, headerLine, events, clubs, typeCounts, totalCount, upcoming, selectedEvent, loadFailed = false, canSchedule, nowIso }: {
  state: CalendarState
  /** "Next 30 days · 6 events · Updated 10:30 AM" */
  headerLine: string
  events: ChampionEvent[]
  clubs: { id: string; name: string }[]
  typeCounts: Record<string, number>
  totalCount: number
  /** null when it couldn't be loaded. */
  upcoming: { list: ChampionEvent[]; total: number } | null
  selectedEvent: ChampionSelectedEvent | null
  /** The events couldn't be read: the calendar shows the error (HMM-631). */
  loadFailed?: boolean
  /** May schedule, edit and cancel events; the server checks it again (HMM-551). */
  canSchedule: boolean
  nowIso: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const href: Href = (o = {}) => calendarHref(state, o)
  // View, period and filters replace the address (no new history entry, no scroll).
  const go = (to: string) => startTransition(() => router.replace(to, { scroll: false }))
  // Opening an event adds to the history, as before, so Back closes it.
  const open = (to: string) => router.push(to, { scroll: false })
  const { view, year, month, day, club, type, q } = state
  const now = new Date(nowIso)
  const todayKey = dayKey(toOrgWallClock(now))
  const clubName = club ? (clubs.find(c => c.id === club)?.name ?? 'Unknown club') : null
  const typeName = type ? (EVENT_TYPE_OPTIONS.find(t => t.value === type)?.label ?? type) : null
  const filtered = hasFilters(state)
  const clearFilters = () => go(href({ club: '', type: '', q: '' }))

  const chips: FilterChip[] = [
    ...(q ? [{ key: 'q', label: `“${q}”`, onRemove: () => go(href({ q: '' })) }] : []),
    ...(typeName ? [{ key: 'type', label: typeName, onRemove: () => go(href({ type: '' })) }] : []),
    ...(clubName ? [{ key: 'club', label: clubName, onRemove: () => go(href({ club: '' })) }] : []),
  ]

  function move(dir: 1 | -1) {
    const d = stepDate(view, year, month, day, dir)
    go(href({ year: String(d.year), month: String(d.month), day: String(d.day) }))
  }
  function goToday() {
    const t = toOrgWallClock(new Date())
    go(href({ year: String(t.getUTCFullYear()), month: String(t.getUTCMonth() + 1), day: String(t.getUTCDate()) }))
  }

  return (
    <div data-hmm-page className={`flex min-w-0 flex-col gap-5 p-6 max-sm:p-4 ${RING_FIX}`}>
      <PageHeader
        section={headerLine}
        title="Events"
        actions={canSchedule ? (
          <Link href={`${BASE_PATH}/new`} className={PRIMARY}>
            <Svg className="h-4 w-4">{EV_ICON.plus}</Svg>Schedule New Event
          </Link>
        ) : undefined}
      />

      <p className="hmm-rise m-0 flex items-start gap-2.5 rounded-[14px] border border-[rgba(30,75,184,.18)] bg-[#EFF4FF] px-4 py-3 text-[13.5px] text-[#1E3A8A] [.hmm-dark_&]:border-[rgba(120,160,255,.25)] [.hmm-dark_&]:bg-[rgba(30,75,184,.18)] [.hmm-dark_&]:text-[#C7D7FB]">
        <Svg className="mt-0.5 h-[17px] w-[17px] flex-none">{EV_ICON.info}</Svg>
        <span>You see events from every club.{canSchedule ? ' You can change only events you created for your own club.' : ''}</span>
      </p>

      {/* As in the prototype: search and filters above the calendar card, not inside it. */}
      <div className="flex min-w-0 flex-col gap-3 [&>div]:border-0! [&>div]:p-0! sm:[&_label]:max-w-[280px]">
        <ListToolbar searchLabel="Search event or venue" placeholder="Search event or venue..." query={q} onSearch={text => go(href({ q: text }))}>
          <ListDropdown
            label="Type"
            heading
            showLabel={false}
            icon={EV_ICON.type}
            value={type}
            highlight={!!type}
            onChange={v => go(href({ type: v }))}
            options={[
              { value: '', label: 'All event types', count: totalCount, separator: true },
              ...EVENT_TYPE_OPTIONS.map(t => ({ value: t.value, label: t.label, count: typeCounts[t.value] ?? 0 })),
            ]}
          />
          <ListDropdown
            label="Club"
            heading
            showLabel={false}
            icon={EV_ICON.club}
            value={club}
            highlight={!!club}
            onChange={v => go(href({ club: v }))}
            options={[{ value: '', label: 'All Clubs', separator: true }, ...clubs.map(c => ({ value: c.id, label: c.name }))]}
          />
        </ListToolbar>
        <FilterChips chips={chips} onClearAll={clearFilters} />
      </div>

      {/* One column up to and including 1280px, as in the prototype. */}
      <div className="grid grid-cols-[minmax(0,1fr)_330px] items-start gap-5 max-[1281px]:grid-cols-1">
        <section aria-label="Event calendar" aria-busy={pending} className="hmm-card min-w-0 hover:transform-none!">
          <div className="flex flex-wrap items-center justify-between gap-3 px-[18px] pb-2.5 pt-4 max-sm:px-4">
            <div className={`flex items-center gap-1.5 max-sm:w-full max-sm:justify-between ${view === 'agenda' ? 'max-sm:hidden' : ''}`}>
              <button type="button" onClick={() => move(-1)} aria-label="Previous" className={`${ICON_BTN} h-[34px]! w-[34px]! rounded-full! border border-hmm-line-strong ${view === 'agenda' ? 'hidden' : ''}`}>
                <Svg className="h-[17px] w-[17px]">{EV_ICON.left}</Svg>
              </button>
              <h2 aria-live="polite" className={`m-0 min-w-[200px] ${view === 'agenda' ? 'mx-0 text-left' : 'mx-2 text-center'} font-[family-name:var(--font-jakarta)]! text-[22px] font-extrabold! tracking-[-0.01em]! whitespace-nowrap text-hmm-ink max-sm:mx-1 max-sm:min-w-0 max-sm:text-[16px]`}>
                {periodLabel(view, year, month, day)}
              </h2>
              <button type="button" onClick={() => move(1)} aria-label="Next" className={`${ICON_BTN} h-[34px]! w-[34px]! rounded-full! border border-hmm-line-strong ${view === 'agenda' ? 'hidden' : ''}`}>
                <Svg className="h-[17px] w-[17px]">{EV_ICON.right}</Svg>
              </button>
              <button type="button" onClick={goToday} className={`${SECONDARY} ml-2 h-[34px]! rounded-full! px-3! text-[12.5px]! ${view === 'agenda' ? 'hidden!' : ''}`}>Today</button>
            </div>
            <div className="ml-auto max-sm:ml-0 max-sm:w-full max-sm:[&>div]:flex max-sm:[&>div]:w-full">
              <SegmentedFilter
                label="View"
                value={view}
                onChange={(v: CalendarView) => go(href({ view: v }))}
                options={VIEW_ORDER.map(v => ({ value: v, label: VIEW_LABEL[v] }))}
              />
            </div>
          </div>

          {pending && <p role="status" className="sr-only">Loading events…</p>}
          <div className={`@container px-5 pb-5 transition-opacity max-sm:px-3 ${pending ? 'opacity-60' : ''}`}>
            {loadFailed ? (
              <LoadErrorState onRetry={() => startTransition(() => router.refresh())} />
            ) : <>
            {filtered && events.length === 0 && view !== 'agenda' && (
              <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-hmm-subtle px-3.5 py-2.5 text-[13px] text-hmm-ink-2">
                No events match your filters.
                <button type="button" onClick={clearFilters} className={`rounded font-semibold text-hmm-link hover:underline ${RING}`}>Clear filters</button>
              </p>
            )}
            {view === 'month' && <MonthView year={year} month={month} events={events} href={href} todayKey={todayKey} />}
            {view === 'week' && <WeekView year={year} month={month} day={day} events={events} href={href} todayKey={todayKey} />}
            {(view === 'quarter' || view === 'year') && <MiniMonths view={view} year={year} month={month} events={events} href={href} go={go} todayKey={todayKey} />}
            {view === 'agenda' && (
              <ListView events={events} href={href} open={open} now={now} filtered={filtered} onClear={clearFilters} />
            )}
            </>}
          </div>
        </section>

        <aside aria-label="Event summary" className="sticky top-[84px] flex flex-col gap-5 max-[1281px]:static max-[1281px]:grid max-[1281px]:grid-cols-2 max-[760px]:grid-cols-1">
          <ComingUpCard upcoming={upcoming} href={href} go={go} />
          <section aria-labelledby="ev-types-h" className="hmm-card flex flex-col gap-1 px-[22px] py-5 hover:transform-none!">
            <h2 id="ev-types-h" className={EYEBROW}>Event types</h2>
            <ul className="m-0 mt-1.5 flex list-none flex-col gap-2.5 p-0">
              {EVENT_TYPE_OPTIONS.map(t => (
                <li key={t.value} className="flex items-center gap-2.5 text-[13.5px] text-hmm-ink">
                  <i aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${typeDot(t.value)}`} />{t.label}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {selectedEvent && (
        <ChampionEventDetails
          event={selectedEvent}
          closeHref={href()}
          editHref={selectedEvent.can_manage ? `${BASE_PATH}/${selectedEvent.id}/edit` : undefined}
        />
      )}
    </div>
  )
}

function periodLabel(view: CalendarView, year: number, month: number, day: number): string {
  if (view === 'agenda') return 'All events'
  if (view === 'year') return String(year)
  if (view === 'quarter') {
    const first = quarterStartMonth(month)
    return `Q${quarterOf(month)} ${year} · ${MONTH_NAMES[first - 1].slice(0, 3)} – ${MONTH_NAMES[first + 1].slice(0, 3)}`
  }
  if (view === 'week') {
    const { start, end } = weekRange(new Date(Date.UTC(year, month - 1, day)))
    const f = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-AU', { ...o, timeZone: 'UTC' })
    return `${f(start, { day: 'numeric', month: 'short' })} – ${f(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
  }
  return `${MONTH_NAMES[month - 1]} ${year}`
}

// A calendar ("wall-clock") day, formatted as UTC.
const dayName = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-AU', { ...o, timeZone: 'UTC' })

// ── Month ───────────────────────────────────────────────────────────────────
// The Month view's short start time, as in the prototype: "4 pm", "4:30 pm".
const shortTime = (iso: string) => timeOf(iso).replace(':00', '')

function Pill({ ev, href, withTime = false, shortTimeOnly = false, dotOnPhone = false }: { ev: ChampionEvent; href: Href; withTime?: boolean; shortTimeOnly?: boolean; dotOnPhone?: boolean }) {
  return (
    <Link
      href={href({ event: ev.id })}
      scroll={false}
      title={ev.title}
      aria-label={`${ev.title}, ${timeRange(ev.starts_at, ev.ends_at)}`}
      style={typeVars(ev.type)}
      className={`flex w-full min-w-0 items-center gap-[5px] rounded-[7px] ${shortTimeOnly ? 'px-1 @min-[840px]:px-1.5' : 'px-1.5'} py-0.5 text-[11px] leading-[1.35] hover:shadow-[inset_0_0_0_1px_var(--td)] ${TONED} ${RING} ${
        dotOnPhone ? 'max-sm:h-6 max-sm:w-6 max-sm:justify-center max-sm:bg-transparent! max-sm:p-0' : ''
      }`}
    >
      <i aria-hidden="true" className={`h-1.5 w-1.5 flex-none rounded-full bg-[var(--td)] ${dotOnPhone ? 'max-sm:h-2 max-sm:w-2' : ''}`} />
      {withTime && <b className="flex-none font-bold">{timeOf(ev.starts_at)}</b>}
      {shortTimeOnly ? (
        // Time and title on one line, as in the prototype; in a narrow calendar the time sits above so both show.
        <span className={`flex min-w-0 flex-col leading-[1.25] @min-[840px]:flex-row @min-[840px]:gap-[5px] ${dotOnPhone ? 'max-sm:hidden' : ''}`}>
          <b className="flex-none whitespace-nowrap font-bold tracking-[-0.02em]">{shortTime(ev.starts_at)}</b>
          <span className="truncate font-medium">{ev.title}</span>
        </span>
      ) : (
        <span className={`truncate font-medium ${dotOnPhone ? 'max-sm:hidden' : ''}`}>{ev.title}</span>
      )}
    </Link>
  )
}

/** All of one day's events with their times; used by "+N more" and the mini calendars. */
function DayList({ label, events, href, onClose, floating, alignRight }: {
  label: string
  events: ChampionEvent[]
  href: Href
  onClose: () => void
  floating: boolean
  alignRight?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('a')?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    const onDown = (e: MouseEvent) => { if (floating && !box.current?.contains(e.target as Node)) onClose() }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [onClose, floating])
  return (
    <div
      ref={box}
      role="dialog"
      aria-label={`Events on ${label}`}
      className={`flex flex-col gap-[5px] rounded-[14px] border bg-hmm-surface p-3 ${
        floating
          ? `absolute top-[calc(100%-6px)] z-30 w-[280px] max-w-[calc(100vw-48px)] border-hmm-line shadow-[0_20px_40px_-12px_rgba(15,23,42,.3)] ${alignRight ? 'right-0' : 'left-0'}`
          : 'my-0.5 border-hmm-line-strong'
      }`}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <b className="text-[13px] text-hmm-ink">{label}</b>
        <button type="button" onClick={onClose} aria-label="Close" className={`${ICON_BTN} h-7! w-7!`}><Svg className="h-4 w-4">{EV_ICON.x}</Svg></button>
      </div>
      <div className="flex max-h-64 flex-col gap-[5px] overflow-y-auto">
        {events.map(ev => <Pill key={ev.id} ev={ev} href={href} withTime />)}
      </div>
    </div>
  )
}

// Weekday names and days outside the month use ink-2, not muted: muted on the
// grey header and outside-month boxes is under 4.5:1 in light mode.
function MonthView({ year, month, events, href, todayKey }: { year: number; month: number; events: ChampionEvent[]; href: Href; todayKey: string }) {
  const { gridStart, gridEnd, firstOfMonth, lastOfMonth } = monthGridRange(year, month)
  const days = gridDays(gridStart, gridEnd)
  const byDay = eventsByDay(events)
  const [open, setOpen] = useState<string | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const close = () => { setOpen(null); opener.current?.focus() }

  return (
    <div className="rounded-[14px] border border-hmm-line bg-hmm-line">
      <div className="grid grid-cols-7 rounded-t-[14px] bg-hmm-subtle" aria-hidden="true">
        {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map(w => (
          <span key={w} className="px-2.5 py-[9px] text-[11px] font-bold tracking-[0.08em] text-hmm-ink-2 max-sm:px-0.5 max-sm:text-center max-sm:text-[10px] max-sm:tracking-normal">{w}</span>
        ))}
      </div>
      <ul className="m-0 grid list-none grid-cols-7 gap-px p-0 [&>li:nth-last-child(7)]:rounded-bl-[14px] [&>li:last-child]:rounded-br-[14px]">
        {days.map((d, i) => {
          const key = dayKey(d)
          const inMonth = d >= firstOfMonth && d <= lastOfMonth
          const isToday = key === todayKey
          const list = byDay[key] ?? []
          const { shown, more } = dayPills(list)
          const label = dayName(d, { weekday: 'long', day: 'numeric', month: 'long' })
          return (
            <li
              key={key}
              aria-label={`${label}${isToday ? ', today' : ''}: ${list.length ? countLabel(list.length) : 'no events'}`}
              className={`relative flex min-h-[112px] min-w-0 flex-col gap-[3px] px-[7px] pb-2 pt-[7px] max-sm:min-h-16 max-sm:flex-row max-sm:flex-wrap max-sm:content-start max-sm:px-[3px] max-sm:py-1 ${
                inMonth ? 'bg-hmm-surface' : 'bg-hmm-subtle'
              } ${isToday ? 'shadow-[inset_0_0_0_1px_var(--hmm-amber)]' : ''}`}
            >
              <div className="flex w-full items-center justify-between">
                <span className={`grid h-6 w-6 place-items-center rounded-full text-[12.5px] ${
                  isToday ? 'bg-hmm-amber font-bold text-[#022C51]' : inMonth ? 'font-semibold text-hmm-ink' : 'font-semibold text-hmm-ink-2'
                }`}>{d.getUTCDate()}</span>
                {isToday && <span aria-hidden="true" className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-hmm-amber-ink max-sm:hidden">Today</span>}
              </div>
              {shown.map(ev => <Pill key={ev.id} ev={ev} href={href} shortTimeOnly dotOnPhone />)}
              {more > 0 && (
                <>
                  <button
                    type="button"
                    aria-expanded={open === key}
                    aria-label={`${more} more on ${label}`}
                    onClick={e => { opener.current = e.currentTarget; setOpen(open === key ? null : key) }}
                    className={`self-start rounded-md px-1.5 py-px text-[11px] font-semibold text-hmm-ink-2 hover:bg-hmm-subtle max-sm:p-0 max-sm:text-[10px] ${RING}`}
                  >
                    +{more} more
                  </button>
                  {open === key && <DayList label={label} events={list} href={href} onClose={close} floating alignRight={i % 7 >= 4} />}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ── Week ────────────────────────────────────────────────────────────────────
function WeekView({ year, month, day, events, href, todayKey }: { year: number; month: number; day: number; events: ChampionEvent[]; href: Href; todayKey: string }) {
  const { start } = weekRange(new Date(Date.UTC(year, month - 1, day)))
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + i)))
  const byDay = eventsByDay(events)
  return (
    <ul className="m-0 grid list-none grid-cols-7 gap-2 p-0 @max-[759px]:grid-cols-1">
      {days.map(d => {
        const key = dayKey(d)
        const isToday = key === todayKey
        const list = byDay[key] ?? []
        return (
          <li key={key} className={`flex min-h-[300px] min-w-0 flex-col rounded-[14px] border bg-hmm-surface @max-[759px]:min-h-0 ${isToday ? 'border-hmm-amber shadow-[0_0_0_3px_var(--hmm-amber-tint)]' : 'border-hmm-line'}`}>
            <h3 className="m-0 flex flex-col items-center gap-0.5 border-b border-hmm-line px-1.5 py-2.5 font-[family-name:var(--font-inter)]! @max-[759px]:flex-row @max-[759px]:justify-start @max-[759px]:gap-2.5 @max-[759px]:px-3 @max-[759px]:py-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-hmm-muted">
                <span aria-hidden="true">{dayName(d, { weekday: 'short' })}</span>
                <span className="sr-only">{dayName(d, { weekday: 'long', day: 'numeric', month: 'long' })}{isToday ? ', today' : ''}</span>
              </span>
              <b aria-hidden="true" className={`grid h-8 w-8 place-items-center rounded-full text-[17px] ${isToday ? 'bg-hmm-amber text-[#022C51]' : 'text-hmm-ink'}`}>{d.getUTCDate()}</b>
            </h3>
            <div className="flex flex-col gap-1.5 p-2">
              {list.length === 0 ? (
                <p className="m-0 pt-2.5 text-center text-[12px] text-hmm-muted">No events</p>
              ) : list.map(ev => (
                <Link
                  key={ev.id}
                  href={href({ event: ev.id })}
                  scroll={false}
                  style={typeVars(ev.type)}
                  className={`flex flex-col gap-0.5 rounded-[10px] border-l-[3px] border-l-[var(--td)] px-[9px] py-2 ${TONED} ${RING}`}
                >
                  <small className="text-[10.5px] font-bold">{timeRange(ev.starts_at, ev.ends_at)}</small>
                  <b className="line-clamp-2 text-[12px] font-semibold leading-[1.3]">{ev.title}</b>
                  <span className="truncate text-[11px] opacity-90"><span className="sr-only">Club: </span>{ev.club_name}</span>
                </Link>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// ── Quarter and Year: mini calendars ────────────────────────────────────────
function MiniMonths({ view, year, month, events, href, go, todayKey }: { view: 'quarter' | 'year'; year: number; month: number; events: ChampionEvent[]; href: Href; go: (to: string) => void; todayKey: string }) {
  const first = view === 'year' ? 1 : quarterStartMonth(month)
  const months = Array.from({ length: view === 'year' ? 12 : 3 }, (_, i) => first + i)
  const byDay = eventsByDay(events)
  const [open, setOpen] = useState<string | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const closeDay = () => { setOpen(null); opener.current?.focus() }
  const yearly = view === 'year'
  return (
    <div className={`grid gap-3.5 grid-cols-1 ${yearly ? '@min-[480px]:grid-cols-2 @min-[720px]:grid-cols-3 @min-[960px]:grid-cols-4' : '@min-[480px]:grid-cols-2 @min-[600px]:grid-cols-3'}`}>
      {months.map(m => {
        const firstDay = new Date(Date.UTC(year, m - 1, 1))
        const last = new Date(Date.UTC(year, m, 0)).getUTCDate()
        const monthEvents = inMonth(events, year, m)
        const mix = typeMix(monthEvents)
        const openDay = open?.startsWith(`${year}-${String(m).padStart(2, '0')}`) ? open : null
        return (
          <section key={m} aria-label={`${MONTH_NAMES[m - 1]} ${year}`} className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-hmm-line bg-hmm-surface px-3 pb-2.5 pt-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="m-0 font-[family-name:var(--font-inter)]! text-[14px] font-bold!">
                <button type="button" title={`Open ${MONTH_NAMES[m - 1]} in month view`} onClick={() => go(href({ view: 'month', month: String(m) }))} className={`rounded text-hmm-ink hover:text-hmm-amber-ink ${RING}`}>
                  {MONTH_NAMES[m - 1]}<span className="sr-only">: open in month view</span>
                </button>
              </h3>
              <span className="text-[11.5px] text-hmm-muted">{monthEvents.length ? countLabel(monthEvents.length) : 'No events'}</span>
            </div>
            <div aria-hidden="true" className="grid grid-cols-7 gap-0.5 text-center">
              {['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].map(w => <span key={w} className="text-[10px] font-bold tracking-[0.04em] text-hmm-muted">{w}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {Array.from({ length: firstDay.getUTCDay() }, (_, i) => <span key={`b${i}`} />)}
              {Array.from({ length: last }, (_, i) => {
                const d = new Date(Date.UTC(year, m - 1, i + 1))
                const key = dayKey(d)
                const list = byDay[key] ?? []
                const isToday = key === todayKey
                const num = <b className={`grid place-items-center rounded-full ${yearly ? 'h-[18px] w-[18px]' : 'h-5 w-5'} ${isToday ? 'bg-hmm-amber font-bold text-[#022C51]' : list.length ? 'font-bold' : 'font-medium'}`}>{i + 1}</b>
                const cls = `flex flex-col items-center gap-0.5 rounded-lg ${yearly ? 'h-7 pt-[3px] text-[11px]' : 'h-[34px] pt-1 text-[12px]'}`
                if (!list.length) return <span key={key} className={`${cls} text-hmm-ink-2`}>{num}</span>
                const types = [...new Set(list.map(e => e.type))].slice(0, 3)
                return (
                  <button
                    key={key}
                    type="button"
                    aria-expanded={openDay === key}
                    aria-label={`${dayName(d, { day: 'numeric', month: 'short', year: 'numeric' })}: ${countLabel(list.length)}`}
                    onClick={e => { opener.current = e.currentTarget; setOpen(openDay === key ? null : key) }}
                    className={`${cls} text-hmm-ink hover:bg-hmm-subtle aria-expanded:bg-hmm-subtle ${RING}`}
                  >
                    {num}
                    <span aria-hidden="true" className="flex h-[5px] gap-0.5">{types.map(t => <i key={t} className={`h-[5px] w-[5px] rounded-full ${typeDot(t)}`} />)}</span>
                  </button>
                )
              })}
            </div>
            {openDay && (
              <DayList
                label={dayName(new Date(`${openDay}T00:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long' })}
                events={byDay[openDay] ?? []}
                href={href}
                onClose={closeDay}
                floating={false}
              />
            )}
            <div role="img" aria-label={`Event types in ${MONTH_NAMES[m - 1]}: ${typeMixText(mix)}`} className="mt-auto flex h-1 gap-0.5 overflow-hidden rounded-full bg-hmm-subtle">
              {mix.map(s => <i key={s.type} className={`block h-full ${typeDot(s.type)}`} style={{ flex: s.count }} />)}
            </div>
          </section>
        )
      })}
    </div>
  )
}

// ── List ────────────────────────────────────────────────────────────────────
// The calendar card is narrower than the table on computers too (about 620px
// at 1280px next to the side column), so the table can scroll sideways at
// every width. The date stays pinned whenever it does (ScrollTable pins it
// only below 1024px), on the page's own surface colour so it works in dark
// mode too, and takes the row's hover colour.
const PINNED_THEME = [
  'relative',
  '[&_tr>*:first-child]:sticky [&_tr>*:first-child]:left-0 [&_tr>*:first-child]:z-[1]',
  '[&_thead_tr>*:first-child]:bg-hmm-surface!',
  '[&_tbody_tr>*:first-child]:bg-hmm-surface!',
  '[&_tbody_tr:hover>*:first-child]:bg-hmm-subtle!',
  '[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!',
].join(' ')

function ListView({ events, href, open: openEvent, now, filtered, onClear }: { events: ChampionEvent[]; href: Href; open: (to: string) => void; now: Date; filtered: boolean; onClear: () => void }) {
  // The live wording; no Schedule button here (no new way to reach scheduling).
  if (events.length === 0) {
    return <EmptyState icon={EV_ICON.cal} title="No events match your filters." action={filtered ? <button type="button" onClick={onClear} className={SECONDARY}>Clear filters</button> : undefined} />
  }
  return (
    <ScrollTable label="Events" minWidth={640} className={`-mx-5 overflow-x-auto max-sm:-mx-3 ${PINNED_THEME}`}>
      <table className="w-full border-collapse text-[13.5px]">
        <caption className="sr-only">All events, soonest first. Past events are marked.</caption>
        <thead>
          <tr className="text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">
            <th scope="col" className="border-b border-hmm-line px-5 py-3 font-semibold">Date &amp; time</th>
            <th scope="col" className="border-b border-hmm-line px-3 py-3 font-semibold">Event</th>
            <th scope="col" className="border-b border-hmm-line px-3 py-3 font-semibold">Type</th>
            <th scope="col" className="border-b border-hmm-line px-3 py-3 font-semibold">Club</th>
            <th scope="col" className="border-b border-hmm-line px-5 py-3 text-right"><span className="sr-only">View</span></th>
          </tr>
        </thead>
        <tbody>
          {events.map(ev => {
            const past = isPast(ev, now)
            const open = href({ event: ev.id })
            return (
              <tr key={ev.id} onClick={() => openEvent(open)} className={`cursor-pointer border-b border-hmm-line last:border-b-0 hover:bg-hmm-subtle ${past ? 'text-hmm-muted' : 'text-hmm-ink'}`}>
                <td className="whitespace-nowrap px-5 py-3 align-middle">
                  <b className={`block text-[13.5px] font-semibold tabular-nums ${past ? 'text-hmm-muted' : 'text-hmm-ink'}`}>{formatOrgDate(ev.starts_at, { day: 'numeric', month: 'short', year: 'numeric' })}</b>
                  <small className="block text-[12.5px] text-hmm-muted">{timeRange(ev.starts_at, ev.ends_at)}</small>
                  {past && <span className="mt-1 inline-block rounded-full bg-hmm-subtle px-1.5 text-[11px] font-semibold text-hmm-muted">Past</span>}
                </td>
                <th scope="row" className="max-w-[260px] px-3 py-3 text-left align-middle font-normal">
                  <b className={`block truncate font-semibold ${past ? 'text-hmm-muted' : 'text-hmm-ink'}`}>{ev.title}</b>
                  <small className="block truncate text-[12.5px] text-hmm-muted">{ev.venue}</small>
                </th>
                <td className="px-3 py-3 align-middle"><TypePill type={ev.type} description={ev.type_description} /></td>
                <td className="max-w-[160px] truncate px-3 py-3 align-middle text-[13px]" title={ev.club_name}>{ev.club_name}</td>
                <td className="px-5 py-3 text-right align-middle">
                  <Link href={open} scroll={false} onClick={e => e.stopPropagation()} aria-label={`View ${ev.title}`} className={`${ICON_BTN} ml-auto h-8! w-8!`}>
                    <Svg className="h-4 w-4">{EV_ICON.eye}</Svg>
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </ScrollTable>
  )
}

// ── Right column: Coming up ─────────────────────────────────────────────────
// The next events that haven't finished, from every club, following the
// filters (as in the prototype). "View all" switches to the List view.
function ComingUpCard({ upcoming, href, go }: { upcoming: { list: ChampionEvent[]; total: number } | null; href: Href; go: (to: string) => void }) {
  let body: ReactNode
  if (!upcoming) body = <p className="m-0 pt-3 text-[13px] text-hmm-muted">We couldn’t load what’s coming up. Please refresh the page.</p>
  else if (!upcoming.list.length) body = <p className="m-0 pt-3 text-[13px] text-hmm-muted">Nothing coming up.</p>
  else body = (
    <ul className="m-0 list-none p-0">
      {upcoming.list.map((ev, i) => (
        <li key={ev.id} className={i ? 'border-t border-hmm-line' : ''}>
          <Link href={href({ event: ev.id })} scroll={false} className={`group flex items-center gap-3.5 rounded-lg py-3 ${RING}`}>
            <DateTile iso={ev.starts_at} type={ev.type} size="lg" />
            <span className="flex min-w-0 flex-col">
              <b className="truncate text-[14px] font-semibold text-hmm-ink group-hover:underline">{ev.title}</b>
              <small className="truncate text-[12.5px] text-hmm-muted">
                <span className="sr-only">{formatOrgDate(ev.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}, </span>
                {timeOf(ev.starts_at)} · {ev.club_name}
              </small>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
  return (
    <section aria-labelledby="ev-up-h" className="hmm-card flex flex-col gap-1 px-[22px] py-5 hover:transform-none!">
      <div className="flex items-center justify-between gap-2 border-b border-hmm-line pb-2.5">
        <h2 id="ev-up-h" className={EYEBROW}>Coming up</h2>
        {upcoming && upcoming.total > upcoming.list.length && (
          <button type="button" onClick={() => go(href({ view: 'agenda' }))} className={`flex-none rounded text-[12.5px] font-semibold text-hmm-link hover:underline ${RING}`}>
            View all<span className="sr-only"> {upcoming.total} in the list</span>
          </button>
        )}
      </div>
      {body}
    </section>
  )
}
