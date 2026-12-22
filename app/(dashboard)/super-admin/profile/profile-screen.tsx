// The redesigned Super Admin Profile page (HMM-349, portal redesign Dec 2026).
// Same look as the redesigned Champion and Club pages: header, a left panel
// with the account, sign-in, role and cover sections, and a right column with
// the summary cards above a card with the Personal details and Cover history
// tabs (HMM-475).

import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Icon } from '@/components/hmm/ui'
import type { AccessGroup } from '@/lib/access-list'
import { CopyEmailButton } from './copy-email-button'
import { CoverHistory } from './cover-history'
import { ProfileCards } from './profile-cards'
import { ProfileDetailsCard } from './profile-details-card'
import { SheetLink } from './sheet-link'
import type { ProfileScreenData } from './load-profile'
import { ROLE_LABELS, coverSummary, initialsOf, memberSince, passwordAgeText } from './profile-model'
import { SECONDARY, TEXT_LINK } from './profile-ui'

export const PI = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
}

// Green pill with darker text in light mode: the theme green on its soft
// background is under 4.5:1 there (same fix as the Gatekeepers list, HMM-465).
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
        {note && <small className="text-[12px] text-hmm-muted">{note}</small>}
      </span>
    </div>
  )
}

function AccessList({ groups }: { groups: AccessGroup[] | null }) {
  if (groups === null) {
    return <p role="alert" className="text-[12.5px] text-hmm-ink-2">We couldn’t load your permissions. Refresh the page to try again.</p>
  }
  if (groups.length === 0) {
    return <p className="text-[12.5px] text-hmm-ink-2">No permissions are turned on for your account.</p>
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

export function ProfileScreen({ data }: { data: ProfileScreenData }) {
  const { profile, pendingEmail, activeClubCount, passwordChangedAt, delegations, access } = data
  const cover = coverSummary(delegations)
  const roleLabel = ROLE_LABELS[profile.role] ?? profile.role

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex min-w-0 flex-col gap-5 p-6 max-sm:p-4">

      {/* ── Header ── */}
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <p className="text-[12.5px] text-hmm-muted">Your profile</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 break-words font-[family-name:var(--font-jakarta)]! text-[28px] font-extrabold! tracking-[-0.02em]! text-hmm-ink max-sm:text-[24px]">{profile.full_name}</h1>
            {/* Only an active account can be signed in, so this is always true here. */}
            <span className={ACTIVE_PILL}><i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />Active</span>
          </div>
          <p className="mt-1 max-w-[64ch] text-[13.5px] text-hmm-ink-2">Your personal details, sign-in and access.</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full">
          <SheetLink href="/super-admin/profile/change-password" className={`${SECONDARY} max-sm:flex-1`}>
            <Icon>{PI.lock}</Icon>Change password
          </SheetLink>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]">

        {/* ── Left panel ── */}
        <aside className="hmm-card hmm-rise flex min-w-0 flex-col divide-y divide-hmm-line hover:transform-none!" style={{ '--d': '60ms' } as CSSProperties} aria-label="Account summary">
          <div className="flex items-center gap-3.5 px-[22px] py-5 max-sm:px-4">
            <span aria-hidden="true" className="grid h-14 w-14 flex-none place-items-center rounded-full bg-gradient-to-br from-[#FBDB8C] to-hmm-amber font-[family-name:var(--font-jakarta)] text-[20px] font-extrabold text-[#022C51] shadow-[0_8px_20px_-8px_rgba(244,172,30,.8)]">
              {initialsOf(profile.full_name)}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <b className="break-words text-[17px] font-semibold text-hmm-ink">{profile.full_name}</b>
              {profile.title && <small className="break-words text-[13px] text-hmm-muted">{profile.title}</small>}
            </div>
          </div>

          <Section title="Account">
            <dl className="m-0 flex flex-col gap-1.5">
              <div className="flex justify-between gap-3 text-[13.5px]">
                <dt className="text-hmm-ink-2">Member since</dt>
                <dd className="m-0 font-semibold text-hmm-ink">{memberSince(profile.created_at)}</dd>
              </div>
            </dl>
          </Section>

          <Section
            title="Sign-in email"
            action={<>
              <CopyEmailButton email={profile.email} />
              <SheetLink href="/super-admin/profile/change-email" className={TEXT_LINK} label={pendingEmail ? 'Change sign-in email again' : 'Change sign-in email'}>
                {pendingEmail ? 'Change again' : 'Change'}
              </SheetLink>
            </>}
          >
            <InfoLine icon={PI.mail} note="Used to sign in to the portal. Password reset links go here too.">
              <span className="break-all">{profile.email}</span>
            </InfoLine>
            {pendingEmail && (
              <p role="status" className="m-0 flex items-start gap-2 rounded-xl border border-hmm-warn/40 bg-hmm-warn-soft px-3 py-2.5 text-[12.5px] text-hmm-ink">
                <Icon className="mt-px h-4 w-4 flex-none text-hmm-amber-ink">{PI.info}</Icon>
                <span>Pending change to <b className="break-all font-semibold">{pendingEmail}</b>. Confirm the links sent to both addresses.</span>
              </p>
            )}
          </Section>

          <Section
            title="Password"
            action={<SheetLink href="/super-admin/profile/change-password" className={TEXT_LINK} label="Change password">Change</SheetLink>}
          >
            <InfoLine icon={PI.lock} note="Other devices sign out when you change it.">
              {passwordAgeText(passwordChangedAt)}
            </InfoLine>
          </Section>

          <Section
            title="Your role"
            action={<span className="rounded-full bg-hmm-teal-soft px-2.5 py-[3px] text-[11.5px] font-bold normal-case tracking-normal text-hmm-ink">{roleLabel}</span>}
          >
            <p className="m-0 text-[12.5px] leading-[1.55] text-hmm-ink-2">
              {activeClubCount === null
                ? 'Oversees every club in the network.'
                : `Oversees all ${activeClubCount} active club${activeClubCount === 1 ? '' : 's'}.`}{' '}
              What you can do right now:
            </p>
            {/* Sheet row 62: the live list from my_access_list, never fixed text. */}
            <AccessList groups={access} />
          </Section>

          <Section title="Cover while you’re away">
            <p role={cover.state === 'error' ? 'alert' : undefined} className="m-0 text-[12.5px] leading-[1.55] text-hmm-ink-2">{cover.text}</p>
            <Link href="/super-admin/permissions/delegations" className={`${SECONDARY} w-full`}>
              {cover.state === 'active' || cover.state === 'scheduled' ? 'Manage cover' : 'Set up cover'}
              <Icon>{PI.arrow}</Icon>
            </Link>
          </Section>
        </aside>

        {/* ── Right column ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <ProfileCards delegations={delegations} />
          <ProfileDetailsCard
            coverCount={delegations?.length}
            coverHistory={<CoverHistory delegations={delegations} />}
            saved={{
              full_name: profile.full_name,
              title: profile.title ?? '',
              phone: profile.phone ?? '',
              office_location: profile.office_location ?? '',
              preferred_language: profile.preferred_language || 'en',
            }}
          />
        </div>
      </div>
    </div>
  )
}
