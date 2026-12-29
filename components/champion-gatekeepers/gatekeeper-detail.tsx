// The Champion's Gatekeeper page (/champion/gatekeepers/[id]) in the Champion
// design (redesign step 4b; design: gatekeepers.html, the detail view): back
// link, name, status and ID; the same actions as before, under the same
// conditions; a side card with ID, contact and club; three figure cards; then
// the Certificates section (restyled in step 5). The page reads the data;
// this only draws it.

import Link from 'next/link'
import type { ReactNode } from 'react'
import { CertChips } from '@/components/certifications/cert-chips'
import type { CurrentCert } from '@/lib/cert-summary'
import { CHAMPION_GATEKEEPERS_PATH, CHAMPION_STATUS_TONE, initials } from '@/lib/champion/gatekeepers'
import { fill, GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import { PERSON_CERT_STATUS_LABEL, type PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'
import { Pill } from './gatekeeper-quick-view'
import { Note } from './panel-ui'
import { NO_CERT_VIEW_MESSAGE } from '@/lib/cert-view'
import { FOCUS, I, Icon, LINK_BTN, SECONDARY_BTN } from './panel-styles'

const T = GATEKEEPER_FORMS_TEXT.detail

export type DetailGatekeeper = {
  id: string
  full_name: string
  email: string
  phone: string | null
  gatekeeper_code: string | null
  is_active: boolean
  deactivation_reason: string | null
  preferred_language: string
}

const STATUS_TEXT: Record<PersonCertStatus, string> = {
  certified: 'text-hmm-ok',
  expiring_soon: 'text-hmm-amber-ink',
  expired: 'text-hmm-err',
  none: 'text-hmm-none',
  inactive: 'text-hmm-none',
}

function Figure({ icon, label, children, sub }: { icon: ReactNode; label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <article className="hmm-card flex min-w-0 flex-col p-2 hover:transform-none!">
      <h2 className="m-0 flex items-center gap-2 px-2.5 pb-3 pt-2.5 font-[family-name:var(--font-inter)]! text-[13px] font-semibold! leading-normal tracking-normal! text-hmm-ink">
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink">
          <Icon>{icon}</Icon>
        </span>
        {label}
      </h2>
      <div className="flex min-h-[116px] flex-1 flex-col justify-center gap-2.5 rounded-[14px] border border-hmm-line bg-hmm-inset p-4">
        {children}
        {sub && <div className="text-[12.5px] text-hmm-muted">{sub}</div>}
      </div>
    </article>
  )
}

function SideSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 border-t border-hmm-line px-5 py-4 first:border-t-0">
      {title && <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[11px] font-bold! uppercase leading-normal tracking-[0.08em]! text-hmm-muted">{title}</h2>}
      {children}
    </div>
  )
}

export function GatekeeperDetail({ gatekeeper: g, status, mayViewCerts = true, certs, types, today, clubName, champion, actions, certificates }: {
  gatekeeper: DetailGatekeeper
  status: PersonCertStatus
  /** HMM-634: off without "View certification journeys"; the figures then say so. */
  mayViewCerts?: boolean
  certs: CurrentCert[]
  types: Map<string, { code: string; name: string; status: string }>
  today: string
  clubName: string | null
  /** The signed-in Champion, shown under the club as in the design. */
  champion: { full_name: string; email: string }
  /** Edit, Resend welcome email, Deactivate / Reactivate: as before. */
  actions: ReactNode
  certificates: ReactNode
}) {
  const language = T.languageNames[g.preferred_language as keyof typeof T.languageNames] ?? g.preferred_language
  const count = (s: string) => certs.filter(c => c.status === s).length
  // Same condition as before for the deactivation reason.
  const showReason = !g.is_active && !!g.deactivation_reason
  return (
    <div data-hmm-page className="mx-auto flex w-full max-w-[1760px] flex-col gap-5 px-7 pb-12 pt-7 text-[14px] leading-normal text-hmm-ink max-[641px]:px-4">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <nav aria-label={T.breadcrumb} className="flex flex-wrap items-center gap-2 text-[13px] text-hmm-muted">
            <Link href={CHAMPION_GATEKEEPERS_PATH} className={`inline-flex items-center gap-[3px] rounded-md font-medium text-hmm-ink-2 hover:text-hmm-ink ${FOCUS}`}>
              <Icon className="h-3.5 w-3.5">{I.left}</Icon>
              {T.back}
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="min-w-0 font-semibold text-hmm-ink [overflow-wrap:anywhere]">{g.full_name}</span>
          </nav>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <h1 className="m-0 font-[family-name:var(--font-hmm-display)]! text-[28px] font-extrabold! leading-[1.15] tracking-[-0.02em]! text-hmm-ink [overflow-wrap:anywhere] max-[761px]:text-[22px]">
              {g.full_name}
            </h1>
            {/* The grey pill's text is a shade darker here: over the page's amber glow it needs it for AA (4.5:1). */}
            {(mayViewCerts || !g.is_active) && (
              <span className={`contents ${CHAMPION_STATUS_TONE[status] === 'none' ? '[&>span]:text-hmm-ink-2' : ''}`}>
                <Pill tone={CHAMPION_STATUS_TONE[status]}>{PERSON_CERT_STATUS_LABEL[status]}</Pill>
              </span>
            )}
            {g.gatekeeper_code && (
              <span className="rounded-md border border-hmm-line bg-hmm-subtle px-[7px] py-0.5 font-mono text-[11.5px] font-semibold text-hmm-ink-2">{g.gatekeeper_code}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 max-[761px]:w-full max-[761px]:[&>*]:flex-1 max-[761px]:[&>a]:justify-center max-[761px]:[&>button]:justify-center">
          {actions}
        </div>
      </section>

      {showReason && (
        <Note tone="warn">{g.deactivation_reason === 'club_deactivated' ? T.clubDeactivated : T.manual}</Note>
      )}

      {/* One column below 1440px, so the certificates table shows its Actions without scrolling (as on My profile). */}
      <div className={`grid grid-cols-[330px_minmax(0,1fr)] items-start gap-[18px] max-[1439px]:grid-cols-1 ${showReason ? '' : 'mt-5 max-[761px]:mt-0'}`}>
        <aside className="hmm-card sticky top-[88px] flex min-w-0 flex-col py-1 hover:transform-none! max-[1439px]:static">
          <SideSection>
            <div className="flex items-center gap-3.5">
              <span
                aria-hidden="true"
                className={`grid h-[52px] w-[52px] flex-none place-items-center rounded-full font-[family-name:var(--font-hmm-display)] text-[19px] font-extrabold ${
                  g.is_active ? 'bg-[linear-gradient(135deg,#FBDB8C,var(--hmm-amber))] text-hmm-on-amber shadow-[0_8px_20px_-8px_rgba(244,172,30,.8)]' : 'bg-hmm-none-soft text-hmm-none'
                }`}
              >
                {initials(g.full_name)}
              </span>
              <div className="flex min-w-0 flex-col items-start gap-[5px]">
                <b className="font-[family-name:var(--font-hmm-display)] text-[17px] font-bold leading-[1.2] [overflow-wrap:anywhere]">{g.full_name}</b>
                {g.gatekeeper_code && <span className="text-[12.5px] text-hmm-muted">{T.gatekeeperId} · {g.gatekeeper_code}</span>}
              </div>
            </div>
          </SideSection>
          <SideSection title={T.contact}>
            {([[I.mail, T.email, g.email], [I.phone, T.phone, g.phone ?? '—'], [I.globe, T.language, language]] as const).map(([icon, label, value]) => (
              <p key={label} className="m-0 flex items-start gap-2 text-[13px] [overflow-wrap:anywhere]">
                <Icon className="mt-px h-[15px] w-[15px] text-hmm-muted">{icon}</Icon>
                <span><span className="sr-only">{label}: </span>{value}</span>
              </p>
            ))}
          </SideSection>
          {clubName && (
            <SideSection title={T.club}>
              <div className="flex flex-col items-start gap-[3px] rounded-[14px] border border-hmm-glass-line bg-hmm-hover px-3.5 py-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-hmm-amber-ink">
                  <Icon className="h-3.5 w-3.5">{I.club}</Icon>
                  {T.club}
                </span>
                <b className="text-[15px] font-semibold [overflow-wrap:anywhere]">{clubName}</b>
                <small className="text-[12.5px] text-hmm-muted">{T.yourClub}</small>
              </div>
              <div className="flex flex-col items-start gap-[3px] rounded-[14px] border border-hmm-glass-line bg-hmm-hover px-3.5 py-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-hmm-amber-ink">
                  <Icon className="h-3.5 w-3.5">{I.user}</Icon>
                  {T.champion}
                </span>
                <b className="text-[15px] font-semibold [overflow-wrap:anywhere]">{champion.full_name}</b>
                <small className="text-[12.5px] text-hmm-muted [overflow-wrap:anywhere]">{champion.email}</small>
                <Link href="/champion/profile" className={`${LINK_BTN} min-h-6 inline-flex items-center gap-1`}>{T.myProfile} <span aria-hidden="true">→</span></Link>
              </div>
            </SideSection>
          )}
        </aside>

        <div className="flex min-w-0 flex-col gap-[18px]">
          <section className="grid grid-cols-3 gap-4 max-[1181px]:grid-cols-2 max-[761px]:grid-cols-1">
            {mayViewCerts ? (
              <>
                <Figure icon={I.shield} label={T.status} sub={<CertChips certs={certs} types={types} today={today} theme="hmm" />}>
                  <p className={`m-0 font-[family-name:var(--font-hmm-display)] text-[22px] font-extrabold leading-tight tracking-[-0.01em] ${STATUS_TEXT[status]}`}>
                    {PERSON_CERT_STATUS_LABEL[status]}
                  </p>
                </Figure>
                <Figure icon={I.file} label={T.certifications} sub={fill(T.counts, { a: count('valid'), b: count('expiring_soon') })}>
                  <p className="m-0 font-[family-name:var(--font-hmm-display)] text-[32px] font-extrabold leading-none tracking-[-0.02em] tabular-nums">{certs.length}</p>
                </Figure>
              </>
            ) : (
              <Figure icon={I.file} label={T.certifications}>
                <p role="note" className="m-0 text-[13.5px] text-hmm-ink-2">{NO_CERT_VIEW_MESSAGE}</p>
              </Figure>
            )}
            <Figure icon={I.globe} label={T.language} sub={T.languageHint}>
              <p className="m-0 font-[family-name:var(--font-hmm-display)] text-[32px] font-extrabold leading-none tracking-[-0.02em] max-[400px]:text-[26px]">{language}</p>
            </Figure>
          </section>
          {certificates}
        </div>
      </div>
    </div>
  )
}

/** The Edit button, as before only for an active Gatekeeper. */
export function EditGatekeeperLink({ id }: { id: string }) {
  return (
    <Link href={`${CHAMPION_GATEKEEPERS_PATH}/${id}/edit`} className={SECONDARY_BTN}>
      <Icon>{I.edit}</Icon>
      {T.edit}
    </Link>
  )
}
