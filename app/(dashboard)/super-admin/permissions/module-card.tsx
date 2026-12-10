import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Icon } from '@/components/hmm/ui'
import { CATEGORY_DISPLAY_TITLES, EVENTS_CATEGORY } from '@/lib/access-list'
import { CERTIFICATIONS_CATEGORY, SUPER_ADMIN_ONLY_REASON } from '@/lib/permissions-catalog'
import { RoleDefaultToggle } from './role-default-toggle'
import { P } from './perm-ui'
import { FOCUS_RING, plural, tabHref, type Badges, type Role } from './permissions-view'

export type ModuleItem = {
  key: string
  label: string
  description: string
  restrictedTo: string | null
  isEnabled: boolean
  badges: Badges
}

// Stored event-permission category; shown with its display title (lib/access-list.ts).
export { EVENTS_CATEGORY }

const CATEGORY_META: Record<string, { icon: ReactNode; blurb: string; title?: string }> = {
  'Community & Gatekeeper Management': {
    icon: P.community,
    blurb: 'Controls who can onboard and organize youth gatekeeper members.',
  },
  [EVENTS_CATEGORY]: {
    title: CATEGORY_DISPLAY_TITLES[EVENTS_CATEGORY],
    icon: P.events,
    blurb: 'Scheduling resilience workshops and recording participant attendance.',
  },
  'Club Communications & Broadcasts': {
    icon: P.comms,
    blurb: 'Managing notifications and public updates sent to club members.',
  },
  'Learning Resources & Library': {
    icon: P.library,
    blurb: 'Access to clinical guides, slide presentations, and training handouts.',
  },
  // Story 10.15. Champions act only on Gatekeepers in their own club (enforced by the database).
  [CERTIFICATIONS_CATEGORY]: {
    icon: P.cert,
    blurb: 'Certification types, official and self-reported certificates. Champions act only on their own club’s Gatekeepers.',
  },
}

const BADGE = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11.5px] font-semibold'

function RowBadges({ item, role }: { item: ModuleItem; role: Role }) {
  const b = item.badges
  if (!b.superAdminOnly && !b.exceptions && !b.groups) return null
  return (
    <span className="flex flex-wrap gap-1.5">
      {b.superAdminOnly && (
        <span className={`${BADGE} text-hmm-ink-2 shadow-[inset_0_0_0_1px_var(--hmm-line-strong)]`}>
          <Icon className="h-3 w-3">{P.lock}</Icon>Super Admin only
        </span>
      )}
      {b.exceptions > 0 && (
        <Link
          href={tabHref('/super-admin/permissions/exceptions', { q: item.label })}
          aria-label={`${plural(b.exceptions, 'exception')} for ${role === 'champion' ? 'Champions' : 'Gatekeepers'} on ${item.label}${b.denied ? `, ${b.denied} denying it` : ''}. Show them`}
          className={`${BADGE} bg-hmm-amber-tint text-hmm-amber-ink hover:underline ${FOCUS_RING}`}
        >
          {plural(b.exceptions, 'exception')}
        </Link>
      )}
      {b.groups > 0 && (
        <Link
          href={tabHref('/super-admin/permissions/groups', { q: item.label })}
          aria-label={`${plural(b.groups, 'active group')} with ${role === 'champion' ? 'Champion' : 'Gatekeeper'} members set ${item.label}. Show them`}
          className={`${BADGE} bg-hmm-navy-soft text-hmm-link hover:underline ${FOCUS_RING}`}
        >
          {plural(b.groups, 'group')}
        </Link>
      )}
    </span>
  )
}

export function ModuleCard({
  category,
  items,
  role,
  loadError = false,
  delay = 0,
}: {
  category: string
  items: ModuleItem[]
  role: Role
  /** The permission list couldn't be loaded: say so instead of showing an empty card. */
  loadError?: boolean
  delay?: number
}) {
  const meta = CATEGORY_META[category] ?? { icon: P.shield, blurb: '' }
  const enabledCount = items.filter(i => i.isEnabled).length
  const headingId = `module-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  return (
    <section aria-labelledby={headingId} className="hmm-card hmm-rise min-w-0 overflow-hidden hover:transform-none!" style={{ '--d': `${delay}ms` } as CSSProperties}>
      <div className="flex items-center gap-2.5 border-b border-hmm-line px-5 py-3.5 max-sm:px-4">
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink"><Icon>{meta.icon}</Icon></span>
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="m-0 font-[family-name:var(--font-inter)]! text-[11.5px] font-bold! uppercase tracking-[0.08em]! text-hmm-muted">{meta.title ?? category}</h2>
          {meta.blurb && <p className="m-0 text-[12.5px] text-hmm-ink-2">{meta.blurb}</p>}
        </div>
        {items.length > 0 && <span className="flex-none whitespace-nowrap text-[12px] font-medium text-hmm-muted">{enabledCount} of {items.length} on</span>}
      </div>
      {items.length === 0 && (
        <p role={loadError ? 'alert' : undefined} className={`m-0 px-5 py-4 text-[13px] ${loadError ? 'text-hmm-err' : 'text-hmm-muted'}`}>
          {loadError ? 'These permissions couldn’t be loaded. Please refresh the page and try again.' : 'No permissions in this module yet.'}
        </p>
      )}
      <ul className="m-0 list-none p-0">
        {items.map((item, i) => (
          <li key={item.key} className={`flex items-center gap-4 px-5 py-4 max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-2 max-sm:px-4 ${i > 0 ? 'border-t border-hmm-line' : ''}`}>
            <div className="flex min-w-0 flex-1 flex-col gap-[3px] max-sm:basis-[calc(100%-60px)]">
              <b className="text-[13.5px] font-semibold text-hmm-ink">{item.label}</b>
              {item.description && <small className="text-[12.5px] leading-[1.45] text-hmm-muted">{item.description}</small>}
              {item.restrictedTo === 'super_admin' && (
                <small id={`${item.key}-locked`} className="text-[12px] leading-4 text-hmm-ink-2">{SUPER_ADMIN_ONLY_REASON}</small>
              )}
            </div>
            <span className="flex justify-end max-sm:order-3 max-sm:w-full max-sm:justify-start"><RowBadges item={item} role={role} /></span>
            {item.restrictedTo ? (
              // Locked off: a switch that can't be changed, read out with its reason (Story 10.15 Sc02).
              <span
                role="switch"
                aria-checked="false"
                aria-disabled="true"
                aria-label={`${item.label} (locked)`}
                aria-describedby={item.restrictedTo === 'super_admin' ? `${item.key}-locked` : undefined}
                title={item.restrictedTo === 'super_admin' ? SUPER_ADMIN_ONLY_REASON : `Reserved for ${item.restrictedTo.replace('_', ' ')}`}
                className="relative inline-flex h-[26px] w-11 flex-none cursor-not-allowed items-center rounded-full bg-hmm-line-strong opacity-50"
              >
                <span aria-hidden="true" className="inline-block h-5 w-5 translate-x-[3px] rounded-full bg-white" />
              </span>
            ) : (
              <RoleDefaultToggle key={role} role={role} permission={item.key} label={item.label} initialEnabled={item.isEnabled} />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
