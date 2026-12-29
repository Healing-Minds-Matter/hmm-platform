import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { pendingEmailChange } from '@/lib/email-change.server'
import { PendingEmailNote } from '@/components/email-pending-notice'
import { CertificatesSection } from '@/components/certifications/certificates-section'
import { CertChips } from '@/components/certifications/cert-chips'
import { Badge } from '@/components/certifications/cert-ui'
import { ContactLine, FigureCard, Figure, I, Icon, Note, PanelSection, btn, initials } from '@/components/hmm/club-page-parts'
import { hasSignedIn } from '@/lib/account-setup.server'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { listStatusOf, personCertStatus } from '@/lib/cert-summary'
import { languageLabel } from '@/lib/gatekeeper-list'
import { todayDateString } from '@/lib/org-date'
import { StatusPill } from '../../clubs/club-quick-view'
import { PERSON_CERT_STATUS_LABEL, type PersonCertStatus } from '../gatekeeper-status'
import { STATUS_TONE } from '../status-tone'
import { GatekeeperStatusControls } from './gatekeeper-status-controls'
import { ResendInviteButton } from './resend-invite-button'

// Super Admin gatekeeper page (portal redesign, Dec 2026; design: the
// prototype's full gatekeeper page). Same data and rules as before the
// redesign: one status across every certification type (personCertStatus),
// "Resend welcome email" only before the first sign-in, and the existing
// certificates section with its actions.

export const metadata = { title: 'Gatekeeper Details — HMM Super Admin' }

const LANG = <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>
const CLUB = <><path d="M3 21h18M5 21V8l7-5 7 5v13" /><path d="M9 21v-6h6v6" /></>
const USER = <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>

const STATUS_TEXT: Record<PersonCertStatus, string> = {
  certified: 'text-hmm-ok',
  expiring_soon: 'text-hmm-amber-ink',
  expired: 'text-hmm-err',
  none: 'text-hmm-ink-2',
  inactive: 'text-hmm-muted',
}

const openLink = 'mt-1 inline-flex items-center gap-1 rounded text-[12px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

function LinkedRecord({ icon, label, warn, children }: { icon: ReactNode; label: string; warn?: boolean; children: ReactNode }) {
  return (
    <div className={`flex flex-col items-start gap-[3px] rounded-[14px] border px-3.5 py-3 ${warn ? 'border-hmm-warn/35 bg-hmm-amber-tint' : 'border-hmm-line bg-hmm-inset'}`}>
      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">
        <Icon className="h-3.5 w-3.5">{icon}</Icon>{label}
      </span>
      {children}
    </div>
  )
}

export default async function GatekeeperDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ renew?: string }> }) {
  const { id } = await params
  const { renew } = await searchParams
  const supabase = await createClient()

  const { data: gatekeeper } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, gatekeeper_code, is_active, deactivation_reason, club_id, preferred_language, clubs!profiles_club_id_fkey(id, name, club_code, district, is_active)')
    .eq('id', id)
    .eq('role', 'gatekeeper')
    .single()

  if (!gatekeeper) notFound()
  // HMM-571: a sign-in email change still waiting for confirmation.
  const pendingEmailP = pendingEmailChange(gatekeeper.id).catch(() => null)

  const club = gatekeeper.clubs as unknown as { id: string; name: string; club_code: string | null; district: string | null; is_active: boolean } | null

  const [canResendInvite, { data: champions }, summary] = await Promise.all([
    // Review Finding 2: an invite can only be resent before first sign-in.
    gatekeeper.is_active ? hasSignedIn(id).then(s => !s, () => false) : Promise.resolve(false),
    // Every active champion of the club: a club can have more than one.
    club
      ? supabase.from('profiles').select('id, full_name, email').eq('club_id', club.id).eq('role', 'champion').eq('is_active', true).order('full_name')
      : Promise.resolve({ data: [] as { id: string; full_name: string; email: string }[] }),
    loadCertSummary(supabase, [id]),
  ])

  const certs = summary.byHolder.get(id) ?? []
  const status = personCertStatus(gatekeeper.is_active, certs)
  const typeMap = new Map(summary.types.map(t => [t.id, t]))
  const valid = certs.filter(c => listStatusOf(c.status) === 'valid').length
  const expiring = certs.filter(c => listStatusOf(c.status) === 'expiring_soon').length
  const language = languageLabel(gatekeeper.preferred_language)

  const pendingEmail = await pendingEmailP
  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">

      {/* ── Header ── */}
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-hmm-muted">
            <Link href="/super-admin/gatekeepers" className="inline-flex flex-none items-center gap-1 rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
              <Icon className="h-3.5 w-3.5">{I.back}</Icon>Gatekeepers
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="truncate text-hmm-ink-2">{gatekeeper.full_name}</span>
          </nav>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 break-words font-[family-name:var(--font-jakarta)]! text-[28px] font-extrabold! tracking-[-0.02em]! text-hmm-ink max-sm:text-[24px]">{gatekeeper.full_name}</h1>
            <Badge tone={STATUS_TONE[status]} theme="hmm">{PERSON_CERT_STATUS_LABEL[status]}</Badge>
            {gatekeeper.gatekeeper_code && (
              <span className="rounded-md bg-hmm-subtle px-2 py-0.5 font-mono text-[12px] text-hmm-ink-2">{gatekeeper.gatekeeper_code}</span>
            )}
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full">
          {gatekeeper.is_active && (
            <Link
              href={`/super-admin/gatekeepers/${id}/edit`}
              className={`${btn} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle max-sm:flex-1`}
            >
              <Icon>{I.edit}</Icon>Edit gatekeeper
            </Link>
          )}
          {canResendInvite && <ResendInviteButton gatekeeperId={id} />}
          <GatekeeperStatusControls gatekeeper={gatekeeper} />
        </div>
      </section>

      {!gatekeeper.is_active && (
        <div role="note" className="hmm-rise flex items-start gap-2.5 rounded-xl border border-hmm-warn/40 bg-hmm-warn-soft px-4 py-3 text-[13px] text-hmm-ink">
          <Icon className="mt-0.5 h-4 w-4 flex-none text-hmm-amber-ink">{I.warn}</Icon>
          <span>{gatekeeper.deactivation_reason === 'club_deactivated' ? 'Deactivated when club was deactivated' : 'Manually deactivated'}</span>
        </div>
      )}

      {/* HMM-540: one column below 1440px, so the certificates table shows its buttons without scrolling (as on the Champion page). */}
      <div className="grid grid-cols-1 items-start gap-5 min-[1440px]:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]">

        {/* ── Left panel ── */}
        <aside className="hmm-card hmm-rise flex min-w-0 flex-col divide-y divide-hmm-line hover:transform-none!" style={{ '--d': '60ms' } as CSSProperties} aria-label="Gatekeeper details">
          <div className="flex items-center gap-3 p-[18px]">
            <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-full text-[15px] font-bold ${gatekeeper.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-subtle text-hmm-muted'}`}>
              {initials(gatekeeper.full_name)}
            </span>
            <div className="min-w-0">
              <b className="block truncate text-[14.5px] font-semibold text-hmm-ink">{gatekeeper.full_name}</b>
              <span className="block truncate text-[12.5px] text-hmm-muted">Gatekeeper ID · {gatekeeper.gatekeeper_code ?? '—'}</span>
            </div>
          </div>

          <PanelSection title="Contact">
            <ContactLine icon={I.mail} label="Email"><span className="block truncate" title={gatekeeper.email}>{gatekeeper.email}</span></ContactLine>
            {pendingEmail && <PendingEmailNote email={pendingEmail.email} expires={pendingEmail.expires} />}
            <ContactLine icon={I.phone} label="Phone">{gatekeeper.phone || '—'}</ContactLine>
            <ContactLine icon={LANG} label="Preferred language">{language}</ContactLine>
          </PanelSection>

          <PanelSection title="Club & champion">
            {club ? (
              <>
                <LinkedRecord icon={CLUB} label="Club">
                  <span className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                    <b className="min-w-0 break-words text-[13.5px] font-semibold text-hmm-ink">{club.name}</b>
                    <StatusPill active={club.is_active} />
                  </span>
                  <small className="break-words text-[12.5px] text-hmm-muted">{club.club_code ?? '—'} · {club.district ? `${club.district} district` : 'No district'}</small>
                  <Link href={`/super-admin/clubs/${club.id}`} className={openLink}>Open club<Icon className="h-3.5 w-3.5">{I.arrow}</Icon></Link>
                </LinkedRecord>
                {champions?.length ? champions.map(champion => (
                  <LinkedRecord key={champion.id} icon={USER} label="Champion">
                    <b className="min-w-0 break-words text-[13.5px] font-semibold text-hmm-ink">{champion.full_name}</b>
                    <small className="max-w-full break-all text-[12.5px] text-hmm-muted">{champion.email}</small>
                    <Link href={`/super-admin/champions/${champion.id}`} className={openLink}>Open champion<Icon className="h-3.5 w-3.5">{I.arrow}</Icon></Link>
                  </LinkedRecord>
                )) : (
                  <LinkedRecord icon={USER} label="Champion" warn>
                    <b className="text-[13.5px] font-semibold text-hmm-amber-ink">No active champion</b>
                    <small className="text-[12.5px] text-hmm-muted">This club has no champion to support this gatekeeper.</small>
                  </LinkedRecord>
                )}
              </>
            ) : (
              <p className="text-[12.5px] text-hmm-muted">No club assigned</p>
            )}
          </PanelSection>
        </aside>

        {/* ── Right column ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Key figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <FigureCard icon={I.cert} label="Certification status" delay={100}>
              <p className={`col-span-2 font-[family-name:var(--font-jakarta)] text-[22px] font-extrabold leading-tight tracking-[-0.01em] ${STATUS_TEXT[status]}`}>
                {PERSON_CERT_STATUS_LABEL[status]}
              </p>
              {certs.length > 0 ? (
                <div className="col-span-2 min-w-0">
                  <CertChips certs={certs} types={typeMap} today={todayDateString()} theme="hmm" />
                </div>
              ) : (
                <Note>No certificates on file</Note>
              )}
            </FigureCard>

            <FigureCard icon={I.ev} label="Certificates" delay={150}>
              <Figure value={String(certs.length)} unit={certs.length === 1 ? 'certificate' : 'certificates'} />
              <Note>{valid} valid · {expiring} expiring soon</Note>
            </FigureCard>

            <FigureCard icon={LANG} label="Preferred language" delay={200}>
              <p className="col-span-2 font-[family-name:var(--font-jakarta)] text-[22px] font-extrabold leading-tight tracking-[-0.01em] text-hmm-ink">{language}</p>
              <Note>From their profile</Note>
            </FigureCard>
          </section>

          {/* Story 10.12 Sc02: certificates with status, dates, number and actions (View, Renew, Edit, Remove), then the journey. */}
          <CertificatesSection holderId={id} holderName={gatekeeper.full_name} openRenew={renew} theme="hmm" />
        </div>
      </div>
    </div>
  )
}
