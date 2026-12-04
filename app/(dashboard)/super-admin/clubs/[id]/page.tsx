import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { ScrollTable } from '@/components/scroll-table'
import { PendingLink } from '@/components/hmm/pending-nav'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { loadCertSummary } from '@/lib/cert-summary.server'
import type { CurrentCert } from '@/lib/cert-summary'
import { clubPlace, pageNumbers } from '@/lib/club-list'
import {
  clubFigures, clubPageHref, filterEvents, filterRoster, hasStarted, pageOf, parseClubPageParams, rosterBadge,
  type ClubPageParams, type Paged, type RosterBadge,
} from '@/lib/club-page'
import { eventTypeLabel, eventTypeStyle, EVENT_TYPE_OPTIONS } from '@/app/(dashboard)/super-admin/events/event-type'
// Event dates/times are shown in Sri Lanka time (see lib/org-date.ts).
import { ORG_TIME_ZONE } from '@/lib/org-date'
import { EVENT_CLUBS_EMBED, isEventForClub } from '@/lib/event-clubs'
import { StatusPill } from '../club-quick-view'
import { ClubStatusControl } from './club-status-control'
import { ClubTabs } from './club-tabs'
import { LinkRow } from './link-row'

// Super Admin club page (portal redesign, Dec 2026; design: the prototype's
// full club page). Same data and rules as before the redesign: lib/club-page.ts
// works out the figures, roster badges, filters and paging.

export const metadata = { title: 'Club Details — HMM Super Admin' }

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString('en-US', { ...o, timeZone: ORG_TIME_ZONE })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: ORG_TIME_ZONE })
const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
const I = {
  back: <path d="m15 18-6-6 6-6" />,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  map: <><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />,
  warn: <><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 17h.01" /></>,
  gk: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>,
  cert: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  ev: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
}

const BADGE: Record<RosterBadge['tone'], string> = {
  ok: 'bg-hmm-ok-soft text-hmm-ok',
  warn: 'bg-hmm-warn-soft text-hmm-amber-ink',
  err: 'bg-hmm-err-soft text-hmm-err',
  none: 'bg-hmm-subtle text-hmm-ink-2',
  off: 'text-hmm-muted',
}

const btn = 'inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3.5 text-[13px] font-semibold transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'
const th = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const td = 'border-b border-hmm-line px-[18px] py-3 align-middle'
// Phones/tablets: tables scroll sideways inside the card with the first column
// pinned (ScrollTable); the pinned cells take the theme's solid background.
// `relative` keeps visually-hidden labels inside the scroll box.
const PINNED_THEME = [
  'relative',
  'max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!',
].join(' ')

export default async function ClubDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string; gkQ?: string; evQ?: string; evType?: string; page?: string }>
}) {
  const { id } = await params
  const sp = parseClubPageParams(await searchParams)
  const supabase = await createClient()

  const { data: club } = await supabase
    .from('clubs')
    .select('id, club_code, name, location, district, description, is_active, created_at, contact_email, contact_phone')
    .eq('id', id)
    .single()

  if (!club) notFound()

  const [{ data: champions }, gatekeepers, { data: events }, certs] = await Promise.all([
    supabase.from('profiles').select('id, full_name, email, is_active').eq('club_id', id).eq('role', 'champion').order('full_name'),
    // Read in batches so nobody past 1,000 is left out (HMM-442).
    fetchAllRows<{ id: string; full_name: string; email: string; is_active: boolean }>((from, to) => supabase
      .from('profiles').select('id, full_name, email, is_active').eq('club_id', id).eq('role', 'gatekeeper')
      .order('full_name').order('id').range(from, to)),
    supabase
      .from('events')
      .select(`id, title, type, type_description, starts_at, ends_at, venue, max_participants, is_cancelled, ${EVENT_CLUBS_EMBED}`)
      .eq('is_cancelled', false)
      .order('starts_at', { ascending: true }),
    loadCertSummary(supabase),
  ])

  const championList = champions ?? []
  const gatekeeperList = gatekeepers
  // Events linked to this club, plus events open to all clubs.
  const eventList = (events ?? []).filter(e => isEventForClub(e, id))
  const f = clubFigures({ champions: championList, gatekeepers: gatekeeperList, byHolder: certs.byHolder, events: eventList })
  const noActiveChampion = club.is_active && f.champions.active === 0
  const place = clubPlace(club.district)

  const roster = pageOf(filterRoster(gatekeeperList, sp.gkQ), sp.page)
  const evts = pageOf(filterEvents(eventList, sp.evQ, sp.evType), sp.page)
  const typeOptions = [
    { value: '', label: 'All event types', count: eventList.length, separator: true },
    ...EVENT_TYPE_OPTIONS.map(o => ({ ...o, count: eventList.filter(e => e.type === o.value).length })),
  ]
  const share = (n: number) => (f.cert.people ? `${(n / f.cert.people) * 100}%` : '0%')
  const gkPct = f.gatekeepers.total ? Math.round((f.gatekeepers.active / f.gatekeepers.total) * 100) : null

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">

      {/* ── Header ── */}
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-hmm-muted">
            <Link href="/super-admin/clubs" className="inline-flex flex-none items-center gap-1 rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus">
              <Icon className="h-3.5 w-3.5">{I.back}</Icon>Clubs
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="truncate text-hmm-ink-2">{club.name}</span>
          </nav>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 break-words font-[family-name:var(--font-jakarta)]! text-[28px] font-extrabold! tracking-[-0.02em]! text-hmm-ink max-sm:text-[24px]">{club.name}</h1>
            <StatusPill active={club.is_active} />
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full">
          <Link
            href={`/super-admin/clubs/${id}/edit`}
            className={`${btn} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle max-sm:flex-1`}
          >
            <Icon>{I.edit}</Icon>Edit club
          </Link>
          <ClubStatusControl club={club} champions={f.champions.active} gatekeepers={f.gatekeepers.active} />
        </div>
      </section>

      {!club.is_active && (
        <div role="note" className="hmm-rise flex items-start gap-2.5 rounded-xl border border-hmm-warn/40 bg-hmm-warn-soft px-4 py-3 text-[13px] text-hmm-ink">
          <Icon className="mt-0.5 h-4 w-4 flex-none text-hmm-amber-ink">{I.warn}</Icon>
          <span>This club is paused. Its members can&apos;t use the portal until it&apos;s reactivated. Records are kept.</span>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]">

        {/* ── Left panel ── */}
        <aside className="hmm-card hmm-rise flex min-w-0 flex-col divide-y divide-hmm-line hover:transform-none!" style={{ '--d': '60ms' } as CSSProperties} aria-label="Club details">
          <div className="flex items-center gap-3 p-[18px]">
            <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-[14px] text-[15px] font-bold ${club.is_active ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-muted'}`}>
              {initials(club.name)}
            </span>
            <div className="min-w-0">
              <b className="block truncate text-[14.5px] font-semibold text-hmm-ink">{club.name}</b>
              <span className="mt-1 inline-block rounded-md bg-hmm-subtle px-2 py-0.5 font-mono text-[11.5px] text-hmm-ink-2">#{club.club_code ?? '—'}</span>
            </div>
          </div>

          <PanelSection title="Contact">
            <ContactLine icon={I.pin} label="Address">{club.location || '—'}</ContactLine>
            <ContactLine icon={I.map} label="District">{place ?? 'No district set'}</ContactLine>
            <ContactLine icon={I.mail} label="Email">{club.contact_email ? <span className="block truncate" title={club.contact_email}>{club.contact_email}</span> : '—'}</ContactLine>
            <ContactLine icon={I.phone} label="Phone">{club.contact_phone || '—'}</ContactLine>
          </PanelSection>

          <PanelSection
            title="Assigned champions"
            action={
              <Link href={`/super-admin/champions?club=${id}`} className="inline-flex items-center gap-1 rounded text-[12px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus">
                Manage<span className="sr-only"> champions</span><Icon className="h-3.5 w-3.5">{I.arrow}</Icon>
              </Link>
            }
          >
            {noActiveChampion && (
              <div className="flex items-start gap-2 rounded-lg border border-hmm-warn/40 bg-hmm-warn-soft px-3 py-2 text-[12.5px] font-semibold text-hmm-amber-ink">
                <Icon className="mt-px h-4 w-4 flex-none">{I.warn}</Icon>This club has no active Champion.
              </div>
            )}
            {championList.length === 0 ? (
              <p className="text-[12.5px] text-hmm-muted">No champions assigned to this club.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {championList.map(c => (
                  <li key={c.id}>
                    <Link
                      href={`/super-admin/champions/${c.id}`}
                      className={`flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus ${c.is_active ? '' : 'opacity-60'}`}
                    >
                      <span aria-hidden="true" className={`grid h-8 w-8 flex-none place-items-center rounded-full text-[11.5px] font-bold ${c.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-subtle text-hmm-muted'}`}>{initials(c.full_name)}</span>
                      <span className="flex min-w-0 flex-col">
                        <b className="truncate text-[13px] font-semibold text-hmm-ink">{c.full_name}</b>
                        <small className="truncate text-[11.5px] text-hmm-muted">{c.email}{c.is_active ? '' : ' · Inactive'}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>

          <PanelSection title="Certifications">
            {f.cert.people === 0 ? (
              <p className="text-[12.5px] text-hmm-muted">No data yet</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                <BreakdownBar label="Valid" value={f.cert.valid} of={f.cert.people} tone="bg-hmm-chart-ok" />
                <BreakdownBar label="Expiring in 90 days" value={f.cert.expiringSoon} of={f.cert.people} tone="bg-hmm-amber" />
                <BreakdownBar label="Not certified" value={f.cert.notCertified} of={f.cert.people} tone="bg-hmm-chart-err" />
                <p className="text-[11.5px] text-hmm-muted">Active champions and gatekeepers, any certification type.</p>
              </div>
            )}
          </PanelSection>

          {club.description && (
            <PanelSection title="About">
              <p className="whitespace-pre-line break-words text-[13px] text-hmm-ink-2">{club.description}</p>
            </PanelSection>
          )}
        </aside>

        {/* ── Right column ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Key figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <FigureCard icon={I.gk} label="Gatekeepers" delay={100}>
              <Figure value={String(f.gatekeepers.total)} unit="total" />
              <Gauge pct={gkPct} />
              <Note>{f.gatekeepers.active} active · {f.gatekeepers.inactive} inactive</Note>
            </FigureCard>

            <FigureCard icon={I.cert} label="Certified" delay={150}>
              <Figure value={f.cert.pct === null ? '–' : `${f.cert.pct}%`} unit="certified" />
              <div
                role="img"
                aria-label={`${f.cert.valid} valid, ${f.cert.expiringSoon} expiring within 90 days, ${f.cert.notCertified} not certified`}
                className="col-span-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-hmm-subtle"
              >
                {f.cert.people > 0 && (
                  <>
                    <span className="h-full bg-hmm-chart-ok" style={{ width: share(f.cert.valid) }} />
                    <span className="h-full bg-hmm-amber" style={{ width: share(f.cert.expiringSoon) }} />
                    <span className="h-full bg-hmm-chart-err" style={{ width: share(f.cert.notCertified) }} />
                  </>
                )}
              </div>
              <Note>{f.cert.certified} certified · {f.cert.expiringSoon} expiring soon</Note>
            </FigureCard>

            <FigureCard icon={I.ev} label="Events" delay={200}>
              <Figure value={String(f.events.upcoming)} unit="upcoming" />
              {f.events.next && (
                <span aria-hidden="true" className="col-start-2 row-start-1 flex h-12 w-12 flex-col items-center justify-center self-start rounded-xl border border-hmm-line bg-hmm-glass-strong leading-none">
                  <small className="text-[10px] font-semibold uppercase tracking-[0.06em] text-hmm-amber-ink">{fmt(f.events.next.starts_at, { month: 'short' })}</small>
                  <b className="mt-0.5 text-[18px] font-extrabold text-hmm-ink">{fmt(f.events.next.starts_at, { day: 'numeric' })}</b>
                </span>
              )}
              <Note>
                {f.events.next
                  ? <>Next: {fmt(f.events.next.starts_at, { month: 'short', day: 'numeric' })} · <span className="text-hmm-ink-2">{f.events.next.title}</span></>
                  : 'No upcoming events'}
              </Note>
            </FigureCard>
          </section>

          <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '250ms' } as CSSProperties} aria-label="Gatekeepers and events">
            <ClubTabs clubId={id} params={sp} rosterCount={gatekeeperList.length} eventCount={eventList.length} typeOptions={typeOptions}>
              {sp.tab === 'roster'
                ? <RosterTable clubId={id} sp={sp} page={roster} byHolder={certs.byHolder} />
                : <EventsTable clubId={id} sp={sp} page={evts} />}
            </ClubTabs>
          </section>
        </div>
      </div>
    </div>
  )
}

// ── Tables ────────────────────────────────────────────────────────────────────

type Gk = { id: string; full_name: string; email: string; is_active: boolean }
type Ev = { id: string; title: string; type: string; type_description: string | null; starts_at: string; ends_at: string | null; venue: string | null; max_participants: number | null }

function RosterTable({ clubId, sp, page, byHolder }: { clubId: string; sp: ClubPageParams; page: Paged<Gk>; byHolder: Map<string, CurrentCert[]> }) {
  if (page.total === 0) {
    return <Empty icon={I.gk} text={sp.gkQ ? 'No gatekeepers match your search.' : 'No gatekeepers assigned to this club.'} />
  }
  return (
    <>
      <ScrollTable label="Gatekeepers" minWidth={680} className={PINNED_THEME}>
        <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
          <thead>
            <tr>
              <th scope="col" className={th}>Name</th>
              <th scope="col" className={th}>Email</th>
              <th scope="col" className={th}>Certification</th>
              <th scope="col" className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {page.rows.map(g => {
              const badge = rosterBadge(g.is_active, byHolder.get(g.id))
              return (
                <LinkRow key={g.id} href={`/super-admin/gatekeepers/${g.id}`} className={`cursor-pointer transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0 ${g.is_active ? '' : 'text-hmm-muted'}`}>
                  {/* Sheet row 19: Super Admins can open every Gatekeeper's profile. */}
                  <th scope="row" className={`${td} text-left font-normal`}>
                    <span className="flex min-w-[180px] max-w-[280px] items-center gap-2.5">
                      <span aria-hidden="true" className={`grid h-8 w-8 flex-none place-items-center rounded-full text-[11.5px] font-bold ${g.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-subtle text-hmm-muted'}`}>{initials(g.full_name)}</span>
                      <Link href={`/super-admin/gatekeepers/${g.id}`} title={g.full_name} className="truncate rounded font-semibold hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus">{g.full_name}</Link>
                    </span>
                  </th>
                  <td className={`${td} text-hmm-ink-2`}><span className="block max-w-[200px] truncate" title={g.email}>{g.email}</span></td>
                  <td className={td}>
                    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-[3px] text-[12px] font-semibold ${BADGE[badge.tone]}`}>{badge.text}</span>
                  </td>
                  <td className={td}><StatusPill active={g.is_active} inactiveLabel="Inactive" /></td>
                </LinkRow>
              )
            })}
          </tbody>
        </table>
      </ScrollTable>
      <Pager clubId={clubId} sp={sp} page={page} what="gatekeepers" />
    </>
  )
}

function EventsTable({ clubId, sp, page }: { clubId: string; sp: ClubPageParams; page: Paged<Ev> }) {
  if (page.total === 0) {
    return <Empty icon={I.ev} text={sp.evQ || sp.evType ? 'No events match your search.' : 'No events scheduled for this club.'} />
  }
  return (
    <>
      <ScrollTable label="Events" minWidth={720} className={PINNED_THEME}>
        <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
          <thead>
            <tr>
              <th scope="col" className={th}>Event</th>
              <th scope="col" className={th}>Date &amp; time</th>
              <th scope="col" className={th}>Venue</th>
              <th scope="col" className={`${th} text-right!`}>Max participants</th>
            </tr>
          </thead>
          <tbody>
            {page.rows.map(e => {
              const past = hasStarted(e.starts_at)
              const dot = eventTypeStyle(e.type).dot
              return (
                <tr key={e.id} className={`[&:last-child>*]:border-b-0 ${past ? 'opacity-70' : ''}`}>
                  <th scope="row" className={`${td} text-left font-normal`}>
                    <span className="flex min-w-[220px] max-w-[340px] items-center gap-3">
                      <span aria-hidden="true" className="flex h-11 w-11 flex-none flex-col items-center justify-center rounded-xl border border-hmm-line bg-hmm-glass-strong leading-none" style={{ boxShadow: `inset 3px 0 0 ${dot}` }}>
                        <small className="text-[9.5px] font-semibold uppercase tracking-[0.06em] text-hmm-muted">{fmt(e.starts_at, { month: 'short' })}</small>
                        <b className="mt-0.5 text-[16px] font-extrabold">{fmt(e.starts_at, { day: 'numeric' })}</b>
                      </span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <b className="truncate font-semibold" title={e.title}>{e.title}</b>
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] text-hmm-ink-2">
                          <i aria-hidden="true" className="h-2 w-2 flex-none rounded-full" style={{ background: dot }} />
                          <span className="truncate">{eventTypeLabel(e.type, e.type_description)}</span>
                        </span>
                      </span>
                    </span>
                  </th>
                  <td className={td}>
                    <b className="block whitespace-nowrap font-semibold">{fmt(e.starts_at, { month: 'short', day: 'numeric', year: 'numeric' })}</b>
                    <small className="mt-0.5 inline-flex items-center gap-1 whitespace-nowrap text-[12px] text-hmm-muted">
                      <Icon className="h-3 w-3">{I.clock}</Icon>
                      {e.ends_at ? `${fmtTime(e.starts_at)} – ${fmtTime(e.ends_at)}` : fmtTime(e.starts_at)}
                    </small>
                  </td>
                  <td className={`${td} text-hmm-ink-2`}>
                    <span className="inline-flex max-w-[240px] items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 flex-none text-hmm-muted">{I.pin}</Icon>
                      <span className="truncate" title={e.venue ?? ''}>{e.venue || '—'}</span>
                    </span>
                  </td>
                  <td className={`${td} text-right tabular-nums text-hmm-ink-2`}>{e.max_participants ?? 'Not specified'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollTable>
      <Pager clubId={clubId} sp={sp} page={page} what="events" />
    </>
  )
}

function Pager({ clubId, sp, page, what }: { clubId: string; sp: ClubPageParams; page: Paged<unknown>; what: string }) {
  const cls = 'grid h-8 min-w-8 place-items-center rounded-lg px-1 text-[13px] tabular-nums'
  const link = (n: number, label: string, children: ReactNode) => (
    <PendingLink key={label} href={clubPageHref(clubId, sp, { page: n })} aria-label={label} className={`${cls} font-medium text-hmm-ink-2 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus`}>
      {children}
    </PendingLink>
  )
  return (
    <nav aria-label={`${what[0].toUpperCase()}${what.slice(1)} pages`} className="flex flex-wrap items-center justify-between gap-3 border-t border-hmm-line px-[18px] py-3.5 text-[13px] text-hmm-ink-2 max-sm:px-4">
      <span>Showing <b className="font-semibold text-hmm-ink">{page.from}–{page.to}</b> of <b className="font-semibold text-hmm-ink">{page.total}</b> {what}</span>
      {page.pages > 1 && (
        <span className="flex items-center gap-1">
          {page.page > 1 ? link(page.page - 1, 'Previous page', '‹') : <span aria-hidden="true" className={`${cls} opacity-35`}>‹</span>}
          {pageNumbers(page.page, page.pages).map((n, i) =>
            n === 'gap' ? (
              <span key={`gap${i}`} aria-hidden="true" className="px-1 text-hmm-muted">…</span>
            ) : n === page.page ? (
              <span key={n} aria-current="page" aria-label={`Page ${n}`} className={`${cls} bg-hmm-amber font-bold text-hmm-on-amber`}>{n}</span>
            ) : (
              link(n, `Page ${n}`, n)
            ),
          )}
          {page.page < page.pages ? link(page.page + 1, 'Next page', '›') : <span aria-hidden="true" className={`${cls} opacity-35`}>›</span>}
        </span>
      )}
    </nav>
  )
}

// ── Small pieces ──────────────────────────────────────────────────────────────

function PanelSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 p-[18px]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function ContactLine({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2.5 text-[13px] text-hmm-ink-2">
      <Icon className="mt-0.5 h-4 w-4 flex-none text-hmm-muted">{icon}</Icon>
      <span className="sr-only">{label}: </span>
      <span className="min-w-0 break-words">{children}</span>
    </p>
  )
}

function BreakdownBar({ label, value, of, tone }: { label: string; value: number; of: number; tone: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[12.5px] text-hmm-ink-2">
        <span>{label}</span><b className="font-semibold tabular-nums text-hmm-ink">{value}</b>
      </div>
      <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-hmm-chart-track">
        <i className={`block h-full rounded-full ${tone}`} style={{ width: `${of ? (value / of) * 100 : 0}%` }} />
      </div>
    </div>
  )
}

function FigureCard({ icon, label, delay, children }: { icon: ReactNode; label: string; delay: number; children: ReactNode }) {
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

function Figure({ value, unit }: { value: string; unit: string }) {
  return (
    <p className="col-start-1 flex items-baseline gap-1.5 whitespace-nowrap font-[family-name:var(--font-jakarta)] text-[32px] font-extrabold leading-none tracking-[-0.02em] text-hmm-ink tabular-nums">
      {value}
      <small className="font-[family-name:var(--font-inter)] text-[13px] font-medium tracking-normal text-hmm-muted">{unit}</small>
    </p>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="col-span-2 min-w-0 truncate text-[12.5px] text-hmm-muted">{children}</p>
}

function Gauge({ pct }: { pct: number | null }) {
  return (
    <div aria-hidden="true" className="col-start-2 row-start-1 h-[48px] w-[86px] self-start">
      <svg viewBox="0 0 110 62" className="h-full w-full overflow-visible">
        <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-hmm-chart-track" />
        <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct ?? 0} 100`} className="stroke-hmm-chart-ok" />
        <text x="55" y="54" textAnchor="middle" className="fill-hmm-ink font-[family-name:var(--font-jakarta)] text-[17px] font-extrabold">{pct === null ? '–' : `${pct}%`}</text>
      </svg>
    </div>
  )
}

function Empty({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-muted">
      <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{icon}</Icon></div>
      <b className="text-[14px] text-hmm-ink">{text}</b>
    </div>
  )
}
