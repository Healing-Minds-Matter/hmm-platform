// The Champion My profile page (Champion redesign 15), from the prototype's
// My profile page and the redesigned Super Admin Profile page
// (super-admin/profile/profile-screen.tsx): header, a left panel with the
// account, sign-in email, password and role, and a right column with the
// figure cards, the details form and the Certifications section.
// Nothing new is editable: club, status, role, member since and the
// sign-in email are read-only, as before.

import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Figure, FigureCard, FigureNote } from '@/components/hmm/page-header'
import { Icon } from '@/components/hmm/ui'
import { CertChips } from '@/components/certifications/cert-chips'
import { CertificatesSection } from '@/components/certifications/certificates-section'
import { todayDateString } from '@/lib/org-date'
import type { AccessGroup } from '@/lib/access-list'
// The live status words, as on the old page's "Certified · 2 certifications" line.
import { PERSON_CERT_STATUS_LABEL, type PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'
import { CopyEmailButton } from './copy-email-button'
import { ProfileDetailsForm } from './profile-details-form'
import { SheetLink } from './sheet-link'
import type { ChampionProfileData } from './load-profile'
import { certFigures, initialsOf, languageLabel, memberSince, passwordAgeText } from './profile-model'
import { SECONDARY, TEXT_LINK } from './profile-ui'

const CHANGE_PASSWORD = '/champion/profile/change-password'

const PI = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  cal: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  back: <path d="m15 18-6-6 6-6" />,
}

// Darker green and amber in light mode: the theme colours on these cards are under 4.5:1 there.
const STATUS_TONE: Record<PersonCertStatus, string> = {
  certified: 'text-[#166534] [.hmm-dark_&]:text-hmm-ok',
  expiring_soon: 'text-hmm-amber-ink',
  expired: 'text-hmm-err',
  none: 'text-hmm-ink-2',
  inactive: 'text-hmm-ink-2',
}
const BAR_TONE = { valid: 'bg-hmm-chart-ok', expiring: 'bg-hmm-amber', expired: 'bg-hmm-chart-err' } as const

// Green pill with darker text in light mode (same as the Super Admin profile).
const ACTIVE_PILL = 'inline-flex items-center gap-[5px] whitespace-nowrap rounded-full bg-hmm-ok-soft px-[9px] py-[3px] text-[11.5px] font-semibold text-[#166534] [.hmm-dark_&]:text-hmm-ok'

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 px-[22px] py-4 max-sm:px-4">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted">{title}</h2>
        {action && <span className="flex items-center gap-3">{action}</span>}
      </div>
      {children}
    </section>
  )
}

function InfoLine({ icon, children, note }: { icon: ReactNode; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-hmm-subtle text-hmm-ink-2"><Icon>{icon}</Icon></span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="break-words text-[13.5px] font-semibold text-hmm-ink">{children}</b>
        {note && <small className="text-[12px] text-hmm-ink-2">{note}</small>}
      </span>
    </div>
  )
}

// Sheet row 62: the live list from my_access_list, never fixed text.
function AccessList({ groups }: { groups: AccessGroup[] }) {
  if (groups.length === 0) {
    return <p className="m-0 text-[12.5px] text-hmm-ink-2">No permissions currently enabled for your account.</p>
  }
  return (
    <div className="flex flex-col gap-3">
      {groups.map(g => (
        <div key={g.category}>
          <h3 className="m-0 mb-1.5 font-[family-name:var(--font-inter)]! text-[12px] font-semibold! tracking-normal! text-hmm-ink-2">{g.title}</h3>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {g.items.map(item => (
              <li key={item.key} className="flex items-start gap-2 text-[13px] text-hmm-ink">
                <Icon className="mt-0.5 h-[15px] w-[15px] flex-none text-hmm-teal">{PI.check}</Icon>
                <span className="min-w-0">{item.label}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export function ProfileScreen({ data }: { data: ChampionProfileData }) {
  const { userId, profile, clubName, passwordChangedAt, access, myCerts, myCertStatus, types, activeGatekeepers } = data
  const figures = certFigures(myCerts)

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex min-w-0 flex-col gap-5 p-6 max-sm:p-4">

      {/* ── Header ── */}
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <nav aria-label="Breadcrumb">
            <ol className="m-0 flex list-none items-center gap-2 p-0 text-[13px] text-hmm-ink-2">
              <li>
                <Link href="/champion" className={`inline-flex items-center gap-0.5 rounded font-medium hover:text-hmm-ink ${'focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'}`}>
                  <Icon className="h-3.5 w-3.5">{PI.back}</Icon>Dashboard
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-semibold text-hmm-ink">My Profile</li>
            </ol>
          </nav>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 break-words font-[family-name:var(--font-jakarta)]! text-[28px] font-extrabold! tracking-[-0.02em]! text-hmm-ink max-sm:text-[24px]">{profile.full_name}</h1>
            {/* Only an active account can be signed in, so this is always true here. */}
            <span className={ACTIVE_PILL}><i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />Active</span>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full">
          <SheetLink href={CHANGE_PASSWORD} className={`${SECONDARY} max-sm:flex-1`}>
            <Icon>{PI.lock}</Icon>Change Password
          </SheetLink>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(300px,340px)_minmax(0,1fr)]">

        {/* ── Left panel ── */}
        <aside className="hmm-card hmm-rise flex min-w-0 flex-col divide-y divide-hmm-line hover:transform-none!" style={{ '--d': '60ms' } as CSSProperties} aria-label="Account summary">
          <div className="flex items-center gap-3.5 px-[22px] py-5 max-sm:px-4">
            <span aria-hidden="true" className="grid h-14 w-14 flex-none place-items-center rounded-full bg-gradient-to-br from-[#FBDB8C] to-hmm-amber font-[family-name:var(--font-jakarta)] text-[20px] font-extrabold text-[#022C51] shadow-[0_8px_20px_-8px_rgba(244,172,30,.8)]">
              {initialsOf(profile.full_name)}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <b className="break-words text-[17px] font-semibold text-hmm-ink">{profile.full_name}</b>
              {profile.title && <small className="break-words text-[13px] text-hmm-ink-2">{profile.title}</small>}
            </div>
          </div>

          <Section title="Account">
            <dl className="m-0 flex flex-col gap-1.5">
              {[
                ['Club', clubName ?? 'No club assigned'],
                ['Member since', memberSince(profile.created_at)],
                ['Language', languageLabel(profile.preferred_language)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 text-[13.5px]">
                  <dt className="text-hmm-ink-2">{k}</dt>
                  <dd className="m-0 min-w-0 break-words text-right font-semibold text-hmm-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section title="Sign-in email" action={<CopyEmailButton email={profile.email} />}>
            <InfoLine icon={PI.mail} note="Used for sign-in. Only a Super Admin can change it.">
              <span className="break-all">{profile.email}</span>
            </InfoLine>
          </Section>

          <Section title="Account password" action={<SheetLink href={CHANGE_PASSWORD} className={TEXT_LINK} label="Change password">Change</SheetLink>}>
            <InfoLine icon={PI.lock} note="Password & Session Protection">{passwordAgeText(passwordChangedAt)}</InfoLine>
          </Section>

          <Section
            title="Role & access"
            action={<span className="rounded-full bg-hmm-teal-soft px-2.5 py-[3px] text-[11.5px] font-bold normal-case tracking-normal text-hmm-ink">Champion</span>}
          >
            <p className="m-0 text-[12.5px] leading-[1.55] text-hmm-ink-2">Club coordinator clearance</p>
            <AccessList groups={access} />
          </Section>
        </aside>

        {/* ── Right column ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Summary" className="@container min-w-0">
            <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2 @3xl:grid-cols-3">
              <FigureCard icon={PI.shield} label="Certification status" delay={80}>
                <p className={`col-span-2 m-0 font-[family-name:var(--font-jakarta)] text-[24px] font-extrabold leading-tight tracking-[-0.02em] ${STATUS_TONE[myCertStatus]}`}>{PERSON_CERT_STATUS_LABEL[myCertStatus]}</p>
                {myCerts.length > 0 && (
                  <div className="col-span-2 min-w-0">
                    <CertChips certs={myCerts} types={types} today={todayDateString()} theme="hmm" />
                  </div>
                )}
              </FigureCard>

              <FigureCard icon={PI.cal} label="Certifications" delay={100}>
                <Figure value={figures.total} />
                {figures.total > 0 && (
                  <div role="img" aria-label={`Your certifications: ${figures.note}`} className="col-span-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-hmm-subtle">
                    {figures.bar.filter(b => b.pct > 0).map(b => <span key={b.key} className={`h-full ${BAR_TONE[b.key]}`} style={{ width: `${b.pct}%` }} />)}
                  </div>
                )}
                <FigureNote>{figures.total ? figures.note : 'No certifications on file'}</FigureNote>
              </FigureCard>

              <FigureCard icon={PI.people} label="Active Gatekeepers" delay={120}>
                <Figure value={activeGatekeepers ?? '–'} />
                <FigureNote>{clubName ? 'Currently active in your club' : 'No club assigned'}</FigureNote>
                {clubName && (
                  <p className="col-span-2 m-0">
                    <Link href="/champion/gatekeepers" className={TEXT_LINK}>View all<span aria-hidden="true">→</span></Link>
                  </p>
                )}
              </FigureCard>
            </div>
          </section>

          <ProfileDetailsForm
            fullName={profile.full_name}
            title={profile.title ?? ''}
            phone={profile.phone ?? ''}
            language={profile.preferred_language || 'en'}
            officeLocation={profile.office_location ?? ''}
          />

          {/* The shared section, unchanged, in the redesign's look (theme="hmm", as on the Super Admin pages). */}
          <CertificatesSection holderId={userId} holderName={profile.full_name} theme="hmm" />
        </div>
      </div>
    </div>
  )
}
