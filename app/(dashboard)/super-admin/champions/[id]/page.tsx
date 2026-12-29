import Link from 'next/link'
import type { CSSProperties } from 'react'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { pendingEmailChange } from '@/lib/email-change.server'
import { PendingEmailNote } from '@/components/email-pending-notice'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { CertificatesSection } from '@/components/certifications/certificates-section'
import { CertChips } from '@/components/certifications/cert-chips'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { todayDateString } from '@/lib/org-date'
import { clubFigures, filterEvents, filterRoster, pageOf, parseClubPageParams } from '@/lib/club-page'
import { EVENT_TYPE_OPTIONS } from '@/app/(dashboard)/super-admin/events/event-type'
import { EVENT_CLUBS_EMBED, isEventForClub } from '@/lib/event-clubs'
import {
  ContactLine, EventsTable, Figure, FigureCard, Gauge, I, Icon, Note, PanelSection, RosterTable, btn, initials,
} from '@/components/hmm/club-page-parts'
import { StatusPill } from '../../clubs/club-quick-view'
import { ClubTabs } from '../../clubs/[id]/club-tabs'
import { ChampionStatusControls } from './champion-status-controls'
import { hasSignedIn } from '@/lib/account-setup.server'
import { ResendInviteButton } from '../../gatekeepers/[id]/resend-invite-button'

// Super Admin champion page (portal redesign, Dec 2026; design: the
// prototype's full champion page). Same data and rules as before the
// redesign: the champion's club figures use the club page's rules
// (lib/club-page.ts) and its tabs and tables (components/hmm/club-page-parts).

export const metadata = { title: 'Champion Details — HMM Super Admin' }

const KEY = <><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 9.8-9.8M16 7l3 3M19 4l2 2" /></>
const USER = <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>

type Person = { id: string; full_name: string; email: string; is_active: boolean }
type GkRow = Person & { phone: string | null }

export default async function ChampionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string; gkQ?: string; evQ?: string; evType?: string; page?: string; renew?: string }>
}) {
  const { id } = await params
  const raw = await searchParams
  const sp = parseClubPageParams(raw)
  const supabase = await createClient()

  const { data: champion } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, title, is_active, deactivation_reason, club_id, clubs!profiles_club_id_fkey(id, name, club_code, district, is_active)')
    .eq('id', id)
    .eq('role', 'champion')
    .single()

  if (!champion) notFound()
  // HMM-571: a sign-in email change still waiting for confirmation.
  const pendingEmailP = pendingEmailChange(champion.id).catch(() => null)

  const club = champion.clubs as unknown as { id: string; name: string; club_code: string | null; district: string | null; is_active: boolean } | null
  const clubId: string | null = champion.club_id

  const [{ data: clubChampions }, gatekeepers, { data: events }, summary, canResendInvite] = await Promise.all([
    clubId
      ? supabase.from('profiles').select('id, full_name, email, is_active').eq('club_id', clubId).eq('role', 'champion')
      : Promise.resolve({ data: [] as Person[] }),
    // Read in batches so nobody past 1,000 is left out (HMM-442).
    clubId
      ? fetchAllRows<GkRow>((from, to) => supabase
          .from('profiles').select('id, full_name, email, phone, is_active').eq('club_id', clubId).eq('role', 'gatekeeper')
          .order('full_name').order('id').range(from, to))
      : Promise.resolve([] as GkRow[]),
    clubId
      ? supabase
          .from('events')
          .select(`id, title, type, type_description, starts_at, ends_at, venue, max_participants, is_cancelled, ${EVENT_CLUBS_EMBED}`)
          .eq('is_cancelled', false)
          .order('starts_at', { ascending: true })
      : Promise.resolve({ data: [] }),
    loadCertSummary(supabase),
    // HMM-567: an invite can only be resent before first sign-in (HMM-126 AC-e).
    champion.is_active ? hasSignedIn(id).then(s => !s, () => false) : Promise.resolve(false),
  ])

  // Events linked to the club, plus events open to all clubs.
  const eventList = clubId ? (events ?? []).filter(e => isEventForClub(e, clubId)) : []
  // "Gatekeepers in this club" and "Club certification rate": a champion isn't
  // given gatekeepers of their own, and a club can have several champions.
  const f = clubFigures({ champions: clubChampions ?? [], gatekeepers, byHolder: summary.byHolder, events: eventList })
  const ownCerts = summary.byHolder.get(id) ?? []
  const typeMap = new Map(summary.types.map(t => [t.id, t]))

  const basePath = `/super-admin/champions/${id}`
  const roster = pageOf(filterRoster(gatekeepers, sp.gkQ), sp.page)
  const evts = pageOf(filterEvents(eventList, sp.evQ, sp.evType), sp.page)
  const typeOptions = [
    { value: '', label: 'All event types', count: eventList.length, separator: true },
    ...EVENT_TYPE_OPTIONS.map(o => ({ ...o, count: eventList.filter(e => e.type === o.value).length })),
  ]
  const share = (n: number) => (f.cert.people ? `${(n / f.cert.people) * 100}%` : '0%')
  const gkPct = f.gatekeepers.total ? Math.round((f.gatekeepers.active / f.gatekeepers.total) * 100) : null
  const gkLabel = club ? `Gatekeepers in ${club.name}` : 'Gatekeepers in club'

  const pendingEmail = await pendingEmailP
  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">

      {/* ── Header ── */}
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-hmm-muted">
            <Link href="/super-admin/champions" className="inline-flex flex-none items-center gap-1 rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
              <Icon className="h-3.5 w-3.5">{I.back}</Icon>Champions
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="truncate text-hmm-ink-2">{champion.full_name}</span>
          </nav>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 break-words font-[family-name:var(--font-jakarta)]! text-[28px] font-extrabold! tracking-[-0.02em]! text-hmm-ink max-sm:text-[24px]">{champion.full_name}</h1>
            <StatusPill active={champion.is_active} inactiveLabel="Inactive" />
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full">
          <Link
            href={`${basePath}/permissions`}
            className={`${btn} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle max-sm:flex-1`}
          >
            <Icon>{KEY}</Icon>View permissions
          </Link>
          {champion.is_active && (
            <Link
              href={`${basePath}/edit`}
              className={`${btn} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle max-sm:flex-1`}
            >
              <Icon>{I.edit}</Icon>Edit champion
            </Link>
          )}
          {canResendInvite && <ResendInviteButton championId={id} />}
          <ChampionStatusControls champion={champion} />
        </div>
      </section>

      {!champion.is_active && (
        <div role="note" className="hmm-rise flex items-start gap-2.5 rounded-xl border border-hmm-warn/40 bg-hmm-warn-soft px-4 py-3 text-[13px] text-hmm-ink">
          <Icon className="mt-0.5 h-4 w-4 flex-none text-hmm-amber-ink">{I.warn}</Icon>
          <span>{champion.deactivation_reason === 'club_deactivated' ? 'Deactivated when club was deactivated' : 'Manually deactivated'}</span>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]">

        {/* ── Left panel ── */}
        <aside className="hmm-card hmm-rise flex min-w-0 flex-col divide-y divide-hmm-line hover:transform-none!" style={{ '--d': '60ms' } as CSSProperties} aria-label="Champion details">
          <div className="flex items-center gap-3 p-[18px]">
            <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-full text-[15px] font-bold ${champion.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-subtle text-hmm-muted'}`}>
              {initials(champion.full_name)}
            </span>
            <div className="min-w-0">
              <b className="block truncate text-[14.5px] font-semibold text-hmm-ink">{champion.full_name}</b>
              <span className="block truncate text-[12.5px] text-hmm-muted">{champion.title || 'Champion'}</span>
            </div>
          </div>

          <PanelSection title="Contact">
            <ContactLine icon={I.mail} label="Email"><span className="block truncate" title={champion.email}>{champion.email}</span></ContactLine>
            {pendingEmail && <PendingEmailNote email={pendingEmail.email} expires={pendingEmail.expires} />}
            <ContactLine icon={I.phone} label="Phone">{champion.phone || '—'}</ContactLine>
          </PanelSection>

          <PanelSection
            title="Assigned club"
            action={club && (
              <Link href={`/super-admin/clubs/${club.id}`} className="inline-flex items-center gap-1 rounded text-[12px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
                Open club<Icon className="h-3.5 w-3.5">{I.arrow}</Icon>
              </Link>
            )}
          >
            {club ? (
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className={`grid h-10 w-10 flex-none place-items-center rounded-[10px] text-[12.5px] font-bold ${club.is_active ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-muted'}`}>
                  {initials(club.name)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-[13.5px] font-semibold text-hmm-ink" title={club.name}>{club.name}</b>
                  <small className="truncate text-[12px] text-hmm-muted">{club.club_code ?? '—'} · {club.district ?? 'No district'}</small>
                </span>
                <StatusPill active={club.is_active} />
              </div>
            ) : (
              <p className="text-[12.5px] text-hmm-muted">No club assigned</p>
            )}
          </PanelSection>
        </aside>

        {/* ── Right column ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Key figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <FigureCard icon={I.gk} label={gkLabel} delay={100}>
              <Figure value={club ? String(f.gatekeepers.total) : '—'} unit="total" />
              {club && <Gauge pct={gkPct} />}
              <Note>{club ? `${f.gatekeepers.active} active · ${f.gatekeepers.inactive} inactive` : 'No club assigned'}</Note>
            </FigureCard>

            <FigureCard icon={I.cert} label="Club certification rate" delay={150}>
              <Figure value={!club || f.cert.pct === null ? '–' : `${f.cert.pct}%`} unit="certified" />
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
              <Note>{club ? `${f.cert.certified} certified · ${f.cert.expiringSoon} expiring soon` : 'No club assigned'}</Note>
            </FigureCard>

            <FigureCard icon={USER} label="Own certifications" delay={200}>
              <Figure value={String(ownCerts.length)} unit={ownCerts.length === 1 ? 'certificate' : 'certificates'} />
              <div className="col-span-2 min-w-0">
                <CertChips certs={ownCerts} types={typeMap} today={todayDateString()} theme="hmm" />
              </div>
            </FigureCard>
          </section>

          {/* Story 10.12 Sc02: certificates with status, dates, number and actions (View, Renew, Edit, Remove), then the journey. */}
          <CertificatesSection holderId={id} holderName={champion.full_name} openRenew={raw.renew} theme="hmm" />

          <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '250ms' } as CSSProperties} aria-label="Gatekeepers and events">
            {club ? (
              <ClubTabs basePath={basePath} params={sp} rosterCount={gatekeepers.length} eventCount={eventList.length} typeOptions={typeOptions}>
                {sp.tab === 'roster'
                  ? <RosterTable basePath={basePath} sp={sp} page={roster} byHolder={summary.byHolder} />
                  : <EventsTable basePath={basePath} sp={sp} page={evts} />}
              </ClubTabs>
            ) : (
              <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-muted">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{I.map}</Icon></div>
                <b className="text-[14px] text-hmm-ink">This champion has no assigned club.</b>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
