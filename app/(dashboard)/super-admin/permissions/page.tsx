import Link from 'next/link'
import { Icon } from '@/components/hmm/ui'
import { createClient } from '@/lib/supabase/server'
import { CERTIFICATIONS_CATEGORY, permissionLabel } from '@/lib/permissions-catalog'
import { EVENTS_CATEGORY, ModuleCard, type ModuleItem } from './module-card'
import { BTN_S, LINK, P, Panel, Pill } from './perm-ui'
import { FOCUS_RING, appliesToRole, delegationStatus, one, permissionBadges, plural, roleNamePlural, tabHref, type GroupForBadge, type Role } from './permissions-view'

// The stored category text (permission_catalog.category). Titles shown on screen
// come from CATEGORY_META in module-card.tsx.
const SHOWN_CATEGORIES = [
  'Community & Gatekeeper Management',
  EVENTS_CATEGORY,
  'Club Communications & Broadcasts',
  'Learning Resources & Library',
  CERTIFICATIONS_CATEGORY,
]

const ROLE_BLURB: Record<Role, string> = {
  champion: 'Champions manage club operations, lead training sessions, and onboard community gatekeepers.',
  gatekeeper: 'Gatekeepers are certified community members who complete training and support their club.',
}

const LAYERS = [
  { n: 1, title: 'Individual exception', sub: 'Set for one named person', cls: 'bg-hmm-amber-tint text-hmm-amber-ink' },
  { n: 2, title: 'Group setting', sub: 'If groups disagree, Deny wins', cls: 'bg-hmm-navy-soft text-hmm-link' },
  { n: 3, title: 'Role default', sub: 'This tab — applies to everyone else', cls: 'bg-hmm-subtle text-hmm-ink-2' },
]

export default async function PermissionsDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>
}) {
  const { role: roleParam } = await searchParams
  const selectedRole: Role = roleParam === 'gatekeeper' ? 'gatekeeper' : 'champion'

  const supabase = await createClient()

  const [{ data: catalog, error: catalogError }, { data: allCatalog }, { data: permRows }, { data: overrideRows, error: overridesError }, { data: delegationRows }, { count: activeCounts }, { data: groupRows, error: groupsError }] =
    await Promise.all([
      supabase
        .from('permission_catalog')
        .select('key, label, description, category, display_order, restricted_to')
        // The original module keys (display order 1–10) plus the Certifications card (Story 10.15).
        .or(`display_order.lte.10,category.eq.${CERTIFICATIONS_CATEGORY}`)
        .order('display_order'),
      supabase.from('permission_catalog').select('key, label'),
      supabase.from('permissions').select('role, permission, is_enabled').in('role', ['champion', 'gatekeeper']),
      supabase
        .from('role_overrides')
        .select('id, permission, is_enabled, updated_at, user:profiles!role_overrides_user_id_fkey(id, full_name, role, club:clubs!profiles_club_id_fkey(name))')
        .order('updated_at', { ascending: false }),
      supabase
        .from('role_delegations')
        .select('id, starts_at, ends_at, ended_early_at, ended_reason, delegator:profiles!role_delegations_delegator_id_fkey(is_active)'),
      // HMM-632: counted by the database (a plain select stops at 1,000 rows).
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', selectedRole).eq('is_active', true),
      supabase
        .from('permission_groups')
        .select('id, name, description, is_active, created_at, group_permissions(permission), group_members(user_id, member:profiles!group_members_user_id_fkey(role))')
        .order('created_at', { ascending: false }),
    ])

  const enabledLookup: Record<string, Record<string, boolean>> = {}
  for (const row of permRows ?? []) {
    enabledLookup[row.permission] ??= {}
    enabledLookup[row.permission][row.role] = row.is_enabled
  }

  type OverrideUser = { id: string; full_name: string; role: string; club: { name: string } | { name: string }[] | null }
  const overrides = ((overrideRows ?? []) as unknown as {
    id: string; permission: string; is_enabled: boolean; updated_at: string; user: OverrideUser | OverrideUser[] | null
  }[]).map(o => ({ ...o, user: one(o.user) }))

  const groupsForBadges: GroupForBadge[] = (groupRows ?? []).map(g => ({
    is_active: g.is_active,
    permissions: (g.group_permissions ?? []).map(p => p.permission),
    memberRoles: (g.group_members ?? []).map(m => one(m.member)?.role ?? null),
  }))
  const overridesForBadges = overrides.map(o => ({ permission: o.permission, is_enabled: o.is_enabled, role: o.user?.role ?? null }))

  const categorized = new Map<string, ModuleItem[]>()
  for (const cat of SHOWN_CATEGORIES) categorized.set(cat, [])
  // HMM-557: a switch with no effect for this role isn't shown or counted.
  const shown = (catalog ?? []).filter(c => appliesToRole(c.key, selectedRole))
  for (const row of shown) {
    categorized.get(row.category)?.push({
      key: row.key,
      label: row.label,
      description: row.description,
      restrictedTo: row.restricted_to,
      isEnabled: row.restricted_to ? false : (enabledLookup[row.key]?.[selectedRole] ?? false),
      badges: permissionBadges(row.key, selectedRole, row.restricted_to, overridesForBadges, groupsForBadges),
    })
  }

  const allowedCount = shown.filter(c => !c.restricted_to && enabledLookup[c.key]?.[selectedRole]).length
  const activeDelegations = (delegationRows ?? []).filter(d =>
    delegationStatus({ ...d, delegatorActive: one(d.delegator)?.is_active ?? true }) === 'active').length
  const activeRoleUserCount = activeCounts ?? 0
  const recentOverrides = overrides.slice(0, 5)
  const activeGroups = (groupRows ?? []).filter(g => g.is_active)
  const labelOf = (key: string) => permissionLabel(key, allCatalog ?? [])
  const rolePlural = roleNamePlural(selectedRole)

  return (
    <div className="flex flex-col gap-5">
      {activeDelegations > 0 && (
        <div role="status" className="flex items-center gap-2.5 rounded-xl border border-hmm-amber/35 bg-hmm-amber-tint px-3.5 py-2.5 text-[12.5px] text-hmm-ink max-sm:flex-wrap">
          <Icon className="h-4 w-4 flex-none text-hmm-amber-ink">{P.swap}</Icon>
          <span className="min-w-0 flex-1">
            {plural(activeDelegations, 'temporary role delegation')} {activeDelegations === 1 ? 'is' : 'are'} active right now — any default change here also applies straight away to the delegate{activeDelegations === 1 ? '' : 's'} borrowing that access.
          </span>
          <Link href="/super-admin/permissions/delegations" className={`whitespace-nowrap text-[12.5px] ${LINK}`}>View delegations →</Link>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5 max-lg:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Role" className="inline-flex gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]">
              {(['champion', 'gatekeeper'] as const).map(r => (
                <Link
                  key={r}
                  href={tabHref('/super-admin/permissions', { role: r })}
                  scroll={false}
                  aria-current={r === selectedRole ? 'true' : undefined}
                  className={`whitespace-nowrap rounded-[7px] px-3 py-[5px] text-[12.5px] transition-colors ${FOCUS_RING} ${
                    r === selectedRole ? 'bg-hmm-glass-strong font-semibold text-hmm-ink shadow-[var(--hmm-shadow)]' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
                  }`}
                >
                  {roleNamePlural(r)}
                </Link>
              ))}
            </div>
            <p className="m-0 text-[13px] text-hmm-muted">
              {catalogError ? 'Permissions couldn’t be loaded.' : `${allowedCount} of ${shown.length} allowed by default for ${activeRoleUserCount} active ${rolePlural}`}
            </p>
          </div>
          <p className="m-0 -mt-1 text-[12.5px] text-hmm-ink-2">{ROLE_BLURB[selectedRole]}</p>

          {(overridesError || groupsError) && (
            <p role="alert" className="m-0 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-2.5 text-[12.5px] text-hmm-ink">
              The exception and group badges couldn’t be loaded, so they are not shown. Refresh the page to try again.
            </p>
          )}

          {SHOWN_CATEGORIES.map((cat, i) => (
            <ModuleCard
              key={cat}
              category={cat}
              items={(categorized.get(cat) ?? []).map(item => (overridesError || groupsError ? { ...item, badges: { ...item.badges, exceptions: 0, denied: 0, groups: 0 } } : item))}
              role={selectedRole}
              loadError={!!catalogError}
              delay={i * 30}
            />
          ))}
        </div>

        <aside aria-label="About permissions" className="flex flex-col gap-4 lg:sticky lg:top-4">
          <Panel title="How access is decided" icon={P.info} labelId="how-access">
            <p className="m-0 text-[13px] leading-[1.5] text-hmm-ink-2">The most specific setting wins. Lower layers are only used when nothing above them is set.</p>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {LAYERS.map(l => (
                <li key={l.n} className="flex items-center gap-3 rounded-[14px] border border-hmm-glass-line bg-hmm-subtle px-3.5 py-3">
                  <span aria-hidden="true" className={`grid h-7 w-7 flex-none place-items-center rounded-full text-[12.5px] font-bold ${l.cls}`}>{l.n}</span>
                  <span className="flex min-w-0 flex-col">
                    <b className="text-[13px] font-semibold text-hmm-ink">{l.title}</b>
                    <small className="text-[12px] text-hmm-muted">{l.sub}</small>
                  </span>
                </li>
              ))}
            </ol>
            <p className="m-0 text-[12px] text-hmm-muted">A delegate also borrows their delegator’s access for the delegation’s dates.</p>
            <Link href="/super-admin/permissions/check" scroll={false} className={`${BTN_S} w-full`}>See it for one person</Link>
          </Panel>

          <Panel
            title="Active exceptions"
            icon={P.key}
            labelId="active-exceptions"
            aside={!overridesError && <span className="rounded-full bg-hmm-amber-tint px-2 py-px text-[11.5px] font-semibold text-hmm-amber-ink">{overrides.length}</span>}
          >
            <p className="m-0 text-[12.5px] text-hmm-muted">People whose access differs from their role default, newest first.</p>
            {overridesError ? (
              <p role="alert" className="m-0 text-[12.5px] text-hmm-err">Exceptions couldn’t be loaded. Refresh the page to try again.</p>
            ) : recentOverrides.length === 0 ? (
              <p className="m-0 text-[12.5px] text-hmm-muted">No individual exceptions are set.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {recentOverrides.map(o => (
                  <li key={o.id} className="rounded-xl border border-hmm-glass-line bg-hmm-subtle px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <b className="min-w-0 truncate text-[12.5px] font-semibold text-hmm-ink">{o.user?.full_name ?? 'A removed user'}</b>
                      <Pill tone={o.is_enabled ? 'ok' : 'deny'}>{o.is_enabled ? 'Allow' : 'Deny'}</Pill>
                    </div>
                    <p className="m-0 mt-1 text-[12.5px] text-hmm-ink-2">{labelOf(o.permission)}</p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-hmm-line pt-1.5">
                      <span className="min-w-0 truncate text-[11.5px] text-hmm-muted">{one(o.user?.club)?.name ?? 'No club'}</span>
                      <Link href={tabHref('/super-admin/permissions/exceptions', { q: o.user?.full_name ?? '' })} className={`text-[12px] ${LINK}`}>
                        Manage<span className="sr-only"> exceptions for {o.user?.full_name ?? 'this person'}</span>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/super-admin/permissions/exceptions/new" scroll={false} className={`${BTN_S} w-full`}>
              <Icon className="h-4 w-4">{P.plus}</Icon>Add exception
            </Link>
          </Panel>

          <Panel
            title="Groups"
            icon={P.users}
            labelId="groups-panel"
            aside={<Link href="/super-admin/permissions/groups" className={`text-[12.5px] ${LINK}`}>View all<span className="sr-only"> groups</span></Link>}
          >
            {groupsError ? (
              <p role="alert" className="m-0 text-[12.5px] text-hmm-err">Groups couldn’t be loaded. Refresh the page to try again.</p>
            ) : activeGroups.length === 0 ? (
              <p className="m-0 text-[12.5px] text-hmm-muted">No active permission groups yet.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {activeGroups.slice(0, 2).map(g => (
                  <li key={g.id}>
                    <Link href={`/super-admin/permissions/groups/${g.id}`} className={`flex items-center gap-2 rounded-xl border border-hmm-glass-line bg-hmm-subtle px-3 py-2.5 hover:bg-hmm-inset ${FOCUS_RING}`}>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="truncate text-[12.5px] font-semibold text-hmm-ink">{g.name}</b>
                        <small className="truncate text-[11.5px] text-hmm-muted">
                          {plural((g.group_members ?? []).length, 'member')}{g.description ? ` · ${g.description}` : ''}
                        </small>
                      </span>
                      <Icon className="h-4 w-4 flex-none text-hmm-muted">{P.arrow}</Icon>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/super-admin/permissions/groups/new" scroll={false} className={`${BTN_S} w-full`}>
              <Icon className="h-4 w-4">{P.plus}</Icon>Create group
            </Link>
          </Panel>

          <p className="m-0 flex gap-2.5 px-1.5 text-[13px] leading-[1.55] text-hmm-ink-2">
            <Icon className="mt-0.5 h-4 w-4 flex-none text-hmm-muted">{P.info}</Icon>
            <span>Changing a default saves straight away and applies to all {activeRoleUserCount} active {rolePlural} without an exception or group setting. Every change is recorded in Audit history.</span>
          </p>
        </aside>
      </div>
    </div>
  )
}
