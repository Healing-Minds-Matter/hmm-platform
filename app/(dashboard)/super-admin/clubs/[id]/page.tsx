import Link from 'next/link'
import type { CSSProperties } from 'react'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { clubPlace } from '@/lib/club-list'
import { clubFigures, filterEvents, filterRoster, pageOf, parseClubPageParams } from '@/lib/club-page'
import { EVENT_TYPE_OPTIONS } from '@/app/(dashboard)/super-admin/events/event-type'
import { EVENT_CLUBS_EMBED, isEventForClub } from '@/lib/event-clubs'
import {
  BreakdownBar, ContactLine, EventsTable, Figure, FigureCard, Gauge, I, Icon, Note, PanelSection, RosterTable,
  btn, fmt, initials,
} from '@/components/hmm/club-page-parts'
import { StatusPill } from '../club-quick-view'
import { ClubStatusControl } from './club-status-control'
import { ClubTabs } from './club-tabs'

// Super Admin club page (portal redesign, Dec 2026; design: the prototype's
// full club page). Same data and rules as before the redesign: lib/club-page.ts
// works out the figures, roster badges, filters and paging. Shared pieces are
// in components/hmm/club-page-parts.tsx (the champion page uses them too).

export const metadata = { title: 'Club Details — HMM Super Admin' }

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

  const [{ data: champions }, gatekeepers, events, certs] = await Promise.all([
    supabase.from('profiles').select('id, full_name, email, is_active').eq('club_id', id).eq('role', 'champion').order('full_name'),
    // Read in batches so nobody past 1,000 is left out (HMM-442).
    fetchAllRows<{ id: string; full_name: string; email: string; phone: string | null; is_active: boolean }>((from, to) => supabase
      .from('profiles').select('id, full_name, email, phone, is_active').eq('club_id', id).eq('role', 'gatekeeper')
      .order('full_name').order('id').range(from, to)),
    // HMM-632: every event, read in batches (a single read stops at 1,000).
    fetchAllRows((from, to) => supabase
      .from('events')
      .select(`id, title, type, type_description, starts_at, ends_at, venue, max_participants, is_cancelled, ${EVENT_CLUBS_EMBED}`)
      .eq('is_cancelled', false)
      .order('starts_at', { ascending: true }).order('id').range(from, to)),
    loadCertSummary(supabase),
  ])

  const championList = champions ?? []
  const gatekeeperList = gatekeepers
  // Events linked to this club, plus events open to all clubs.
  const eventList = events.filter(e => isEventForClub(e, id))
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
            <Link href="/super-admin/clubs" className="inline-flex flex-none items-center gap-1 rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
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
              <Link href={`/super-admin/champions?club=${id}`} className="inline-flex items-center gap-1 rounded text-[12px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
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
                      className={`flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${c.is_active ? '' : 'opacity-60'}`}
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
            <ClubTabs basePath={`/super-admin/clubs/${id}`} params={sp} rosterCount={gatekeeperList.length} eventCount={eventList.length} typeOptions={typeOptions}>
              {sp.tab === 'roster'
                ? <RosterTable basePath={`/super-admin/clubs/${id}`} sp={sp} page={roster} byHolder={certs.byHolder} />
                : <EventsTable basePath={`/super-admin/clubs/${id}`} sp={sp} page={evts} />}
            </ClubTabs>
          </section>
        </div>
      </div>
    </div>
  )
}
