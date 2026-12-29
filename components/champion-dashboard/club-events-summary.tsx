import Link from 'next/link'
import type { EventSummary } from '@/actions/champion-dashboard'
import { Icon } from '@/components/hmm/ui'
import { CI } from '@/components/champion/shell-icons'
import { eventTypeLabel, eventTypeStyle } from '@/app/(dashboard)/super-admin/events/event-type'
import { formatOrgDate, formatOrgTime, toOrgWallClock } from '@/lib/org-date'
import { dayTile } from '@/lib/champion/dashboard'
import { DASHBOARD_TEXT, fill } from '@/lib/champion/text'
import { CARD, CardHead, ROW_LINK } from './dashboard-ui'
import { LoadError } from '@/components/load-error'

const T = DASHBOARD_TEXT.events

// Shown in Sri Lanka time (see lib/org-date.ts).
const time = (iso: string) => formatOrgTime(iso, { hour: 'numeric', minute: '2-digit' }, 'en-US')

// Figma showed "18 registered / Max capacity: 20" and, for completed
// sessions, "28 Attended" + "96% Satisfaction" + "View Attendee Feedback" —
// none of that is backed: event_registrations exists in the schema but has
// zero consuming UI anywhere (no Gatekeeper app to register from), and no
// satisfaction/rating column exists at all. Real fields only: type, date,
// time, venue, description, and max_participants (the actual cap, not a fake
// registered count against it). Each row opens the event on the calendar.
function EventRow({ event }: { event: EventSummary }) {
  const details = [
    event.ends_at ? `${time(event.starts_at)} – ${time(event.ends_at)}` : time(event.starts_at),
    event.venue,
    event.max_participants ? fill(T.capacity, { n: event.max_participants }) : null,
  ].filter(Boolean).join(' · ')

  return (
    <li className="[&+&]:border-t [&+&]:border-hmm-line">
      <Link href={`/champion/events?${new URLSearchParams({ event: event.id })}`} className={ROW_LINK}>
        <span aria-hidden="true" className="flex h-[46px] w-[42px] flex-none flex-col items-center justify-center rounded-[10px] bg-hmm-amber-tint leading-[1.05] transition-transform duration-200 group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
          <small className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-hmm-muted">{formatOrgDate(event.starts_at, { month: 'short' }, 'en-US')}</small>
          <b className="font-[family-name:var(--font-jakarta)] text-[17px] font-extrabold text-hmm-amber-ink">{dayTile(toOrgWallClock(event.starts_at).getUTCDate())}</b>
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-[13.5px] font-semibold leading-normal text-hmm-ink">{event.title}</b>
          <span className="block text-[12px] leading-normal text-hmm-muted">{details}</span>
          {event.description && <span className="line-clamp-1 text-[12px] leading-normal text-hmm-muted">{event.description}</span>}
        </span>
        <span
          className="inline-flex max-w-[40%] flex-none items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--td)_16%,transparent)] px-2.5 py-[3px] text-[11.5px] font-semibold leading-normal text-hmm-ink max-[761px]:hidden"
          style={{ '--td': eventTypeStyle(event.type).dot } as React.CSSProperties}
        >
          <i aria-hidden="true" className="h-[7px] w-[7px] flex-none rounded-full bg-[var(--td)]" />
          {eventTypeLabel(event.type, event.type_description)}
        </span>
      </Link>
    </li>
  )
}

function EventList({ events, empty }: { events: EventSummary[] | null; empty: string }) {
  // null: couldn't be read (HMM-631).
  if (!events) return <LoadError className="py-6" />
  if (!events.length) return <p className="m-0 text-[14px] text-hmm-muted">{empty}</p>
  return <ul className="m-0 flex list-none flex-col p-0">{events.map(e => <EventRow key={e.id} event={e} />)}</ul>
}

export function ClubEventsSummary({ upcoming, completed }: { upcoming: EventSummary[] | null; completed: EventSummary[] | null }) {
  const calendar = (
    <Link
      href="/champion/events"
      className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-4 text-[13.5px] font-semibold text-hmm-ink no-underline backdrop-blur-[18px] transition-[background,transform] duration-200 hover:-translate-y-px hover:bg-hmm-subtle active:translate-y-0 active:scale-[.98] focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <Icon className="h-[17px] w-[17px]">{CI.ev}</Icon>
      {T.calendar}
    </Link>
  )

  return (
    <section className="mt-4 grid grid-cols-1 gap-4 min-[1081px]:grid-cols-2">
      <article className={CARD} style={{ '--d': '540ms' } as React.CSSProperties}>
        <CardHead title={upcoming ? fill(T.upcoming, { n: upcoming.length }) : T.upcomingNoCount} sub={T.upcomingSub} right={calendar} />
        <EventList events={upcoming} empty={T.noUpcoming} />
      </article>
      <article className={CARD} style={{ '--d': '600ms' } as React.CSSProperties}>
        <CardHead title={T.completed} sub={T.completedSub} />
        <EventList events={completed} empty={T.noCompleted} />
      </article>
    </section>
  )
}
