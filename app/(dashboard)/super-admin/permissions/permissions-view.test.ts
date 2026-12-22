import { describe, expect, it, vi } from 'vitest'
import {
  activeTab, auditActor, auditPeopleIds, canEndDelegation, confirmWith, delegationStatus, describeAudit,
  endEarlyMessage, filterAudit, filterDelegations, filterExceptions, filterGroups, groupAccess, isNextRedirect,
  matches, parseQuery, permissionBadges, plural, removeMemberMessage, revokeMessage, tabCounts, tabHref,
  type DelegationRow, type ExceptionRow, type GroupRow,
} from './permissions-view'

const NOW = new Date('2026-12-08T06:00:00Z')
const deleg = (o: Partial<DelegationRow> = {}): DelegationRow => ({
  id: 'd1', starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-20T00:00:00Z', ended_early_at: null, ended_reason: null,
  delegatorActive: true, delegator: { name: 'ZZ Ana Perera', club: 'ZZ Club One' }, delegate: { name: 'ZZ Ben Silva', club: 'ZZ Club Two' }, ...o,
})

describe('tab counts', () => {
  it('counts every exception, active groups and delegations active right now', () => {
    const counts = tabCounts({
      exceptionCount: 3,
      groups: [{ is_active: true }, { is_active: false }, { is_active: true }],
      delegations: [
        deleg(), // active
        deleg({ starts_at: '2026-12-10T00:00:00Z' }), // scheduled
        deleg({ ends_at: '2026-12-02T00:00:00Z' }), // expired
        deleg({ ended_early_at: '2026-12-03T00:00:00Z' }), // ended early
        deleg({ delegatorActive: false }), // delegator deactivated
      ],
    }, NOW)
    expect(counts).toEqual({ exceptions: 3, groups: 2, delegations: 1 })
  })

  it('knows which tab a page belongs to', () => {
    expect(activeTab('/super-admin/permissions')).toBe('defaults')
    expect(activeTab('/super-admin/permissions/check')).toBe('defaults')
    expect(activeTab('/super-admin/permissions/effective/abc')).toBe('defaults')
    expect(activeTab('/super-admin/permissions/exceptions/new')).toBe('exceptions')
    expect(activeTab('/super-admin/permissions/groups/abc')).toBe('groups')
    expect(activeTab('/super-admin/permissions/delegations')).toBe('delegations')
    expect(activeTab('/super-admin/permissions/audit')).toBe('audit')
  })
})

describe('delegation status (same rules as before the redesign)', () => {
  it.each([
    [deleg(), 'active', true],
    [deleg({ starts_at: '2026-12-10T00:00:00Z' }), 'scheduled', true],
    [deleg({ ends_at: '2026-12-08T06:00:00Z' }), 'expired', false],
    [deleg({ ended_early_at: '2026-12-05T00:00:00Z', ended_reason: 'manual' }), 'ended_early', false],
    [deleg({ ended_early_at: '2026-12-05T00:00:00Z', ended_reason: 'delegator_deactivated' }), 'ended_deactivated', false],
    [deleg({ delegatorActive: false }), 'ended_deactivated', false],
  ] as const)('%#: %s', (d, status, canEnd) => {
    expect(delegationStatus(d, NOW)).toBe(status)
    expect(canEndDelegation(d, NOW)).toBe(canEnd)
  })
})

describe('role-default badges', () => {
  const overrides = [
    { permission: 'a', is_enabled: true, role: 'champion' },
    { permission: 'a', is_enabled: false, role: 'champion' },
    { permission: 'a', is_enabled: true, role: 'gatekeeper' },
    { permission: 'b', is_enabled: true, role: 'champion' },
  ]
  const groups = [
    { is_active: true, permissions: ['a'], memberRoles: ['champion', 'gatekeeper'] },
    { is_active: true, permissions: ['a'], memberRoles: ['gatekeeper'] },
    { is_active: false, permissions: ['a'], memberRoles: ['champion'] }, // archived: not counted
    { is_active: true, permissions: ['b'], memberRoles: ['champion'] },
  ]

  it('counts exceptions and groups for the chosen role only', () => {
    expect(permissionBadges('a', 'champion', null, overrides, groups)).toEqual({ superAdminOnly: false, exceptions: 2, denied: 1, groups: 1 })
    expect(permissionBadges('a', 'gatekeeper', null, overrides, groups)).toEqual({ superAdminOnly: false, exceptions: 1, denied: 0, groups: 2 })
    expect(permissionBadges('c', 'champion', null, overrides, groups)).toEqual({ superAdminOnly: false, exceptions: 0, denied: 0, groups: 0 })
  })

  it('marks Super-Admin-only permissions', () => {
    expect(permissionBadges('x', 'champion', 'super_admin', [], []).superAdminOnly).toBe(true)
  })

  it('says "1 exception" / "2 groups"', () => {
    expect(plural(1, 'exception')).toBe('1 exception')
    expect(plural(2, 'group')).toBe('2 groups')
  })
})

describe('search on every tab', () => {
  it('matches any field, case ignored; empty search keeps everything', () => {
    expect(matches('', 'x')).toBe(true)
    expect(matches('ANA', 'zz ana perera')).toBe(true)
    expect(matches('nobody', 'zz ana perera', null)).toBe(false)
  })

  it('reads ?q= safely', () => {
    expect(parseQuery(undefined)).toBe('')
    expect(parseQuery(['  ana ', 'x'])).toBe('ana')
    expect(parseQuery('x'.repeat(200))).toHaveLength(100)
  })

  it('builds tab links with search and page', () => {
    expect(tabHref('/p/audit')).toBe('/p/audit')
    expect(tabHref('/p/audit', { q: 'bulk import', page: 2 })).toBe('/p/audit?q=bulk+import&page=2')
    expect(tabHref('/p/audit', { page: 1 })).toBe('/p/audit')
  })

  it('filters exceptions by person, club, role and permission label', () => {
    const rows: ExceptionRow[] = [
      { id: '1', user_id: 'u1', permission: 'bulk_import', is_enabled: true, name: 'ZZ Ana', role: 'champion', club: 'ZZ Lions', label: 'Bulk import Gatekeepers' },
      { id: '2', user_id: 'u2', permission: 'delete_ann', is_enabled: false, name: 'ZZ Ben', role: 'gatekeeper', club: null, label: 'Delete announcements' },
    ]
    expect(filterExceptions(rows, 'bulk').map(r => r.id)).toEqual(['1'])
    expect(filterExceptions(rows, 'lions').map(r => r.id)).toEqual(['1'])
    expect(filterExceptions(rows, 'gatekeeper').map(r => r.id)).toEqual(['1', '2'])
    expect(filterExceptions(rows, 'ben').map(r => r.id)).toEqual(['2'])
  })

  it('filters groups by name, description, member and permission', () => {
    const rows: GroupRow[] = [
      { id: 'g1', name: 'ZZ District coordinators', description: 'Several clubs', is_active: true, members: [{ name: 'ZZ Ana', role: 'champion' }], permissionLabels: ['Bulk import Gatekeepers'] },
      { id: 'g2', name: 'ZZ New Champions', description: null, is_active: false, members: [], permissionLabels: [] },
    ]
    expect(filterGroups(rows, 'district').map(g => g.id)).toEqual(['g1'])
    expect(filterGroups(rows, 'ana').map(g => g.id)).toEqual(['g1'])
    expect(filterGroups(rows, 'bulk import').map(g => g.id)).toEqual(['g1'])
    expect(filterGroups(rows, 'new').map(g => g.id)).toEqual(['g2'])
  })

  it('filters delegations by person or club', () => {
    const rows = [deleg(), deleg({ id: 'd2', delegator: { name: 'ZZ Cara', club: null }, delegate: { name: 'ZZ Dan', club: 'ZZ Hawks' } })]
    expect(filterDelegations(rows, 'hawks').map(d => d.id)).toEqual(['d2'])
    expect(filterDelegations(rows, 'ben silva').map(d => d.id)).toEqual(['d1'])
  })

  it('filters audit entries by actor, action or details', () => {
    const rows = [
      { id: '1', action: 'x', when: '8 Dec 2026, 10:00 AM', actor: 'ZZ Admin', actionLabel: 'Group created', details: '“ZZ Coordinators”' },
      { id: '2', action: 'y', when: '7 Dec 2026, 9:00 AM', actor: 'System (scheduled)', actionLabel: 'Delegation expired', details: 'ZZ Ana → ZZ Ben' },
    ]
    expect(filterAudit(rows, 'coordinators').map(r => r.id)).toEqual(['1'])
    expect(filterAudit(rows, 'system').map(r => r.id)).toEqual(['2'])
    expect(filterAudit(rows, 'expired').map(r => r.id)).toEqual(['2'])
  })
})

describe('audit wording', () => {
  const names = new Map([['u1', 'ZZ Ana Perera'], ['u2', 'ZZ Ben Silva']])
  const labels = new Map([['bulk_import', 'Bulk import Gatekeepers']])

  it('shows people by name and permissions by label, never an id', () => {
    expect(describeAudit('permission.individual_exception_granted', { user_id: 'u1', permission: 'bulk_import', is_enabled: true }, names, labels))
      .toBe('ZZ Ana Perera · Bulk import Gatekeepers → Allow')
    expect(describeAudit('permission.individual_exception_revoked', { user_id: 'gone', permission: 'bulk_import' }, names, labels))
      .toBe('a removed user · Bulk import Gatekeepers exception removed')
    expect(describeAudit('permission.role_default_updated', { role: 'champion', permission: 'bulk_import', new_value: false, prior_value: true }, names, labels))
      .toBe('Champion · Bulk import Gatekeepers → Disabled (was Enabled)')
    expect(describeAudit('permission_group.member_added', { user_id: 'u2' }, names, labels)).toBe('ZZ Ben Silva')
    expect(describeAudit('permission_group.permission_updated', { permission: 'other_key', new_setting: 'unset' }, names, labels)).toBe('other_key → Not set')
  })

  it('keeps the delegation started / expired entries (#111)', () => {
    const started = describeAudit('role_delegation.activated', { delegator_id: 'u1', delegate_id: 'u2', occurred_at: '2026-12-01T00:00:00Z' }, names, labels)
    expect(started).toContain('ZZ Ana Perera → ZZ Ben Silva')
    expect(started).toContain('started')
    expect(describeAudit('role_delegation.expired', { delegator_id: 'u1', delegate_id: 'u2', occurred_at: '2026-12-20T00:00:00Z' }, names, labels)).toContain('expired')
    expect(auditActor('role_delegation.expired', null)).toBe('System (scheduled)')
    expect(auditActor('permission.role_default_updated', null)).toBe('—')
    expect(auditActor('permission.role_default_updated', 'ZZ Admin')).toBe('ZZ Admin')
  })

  it('collects every person id for one name lookup', () => {
    expect(auditPeopleIds([
      { action: 'permission.individual_exception_granted', details: { user_id: 'u1' } },
      { action: 'role_delegation.created', details: { delegator_id: 'u2', delegate_ids: ['u3', 'u1'] } },
      { action: 'permission_group.created', details: null },
    ]).sort()).toEqual(['u1', 'u2', 'u3'])
  })
})

describe('confirm flows', () => {
  it('words the dialogs without promising the role default', () => {
    expect(revokeMessage('ZZ Ana', 'Bulk import Gatekeepers', 'champion'))
      .toBe('ZZ Ana goes back to their group setting or the Champion default for “Bulk import Gatekeepers”.')
    expect(endEarlyMessage('ZZ Ana', 'ZZ Ben')).toContain('ZZ Ben stops borrowing ZZ Ana’s access straight away')
    expect(removeMemberMessage(null, 'ZZ Coordinators')).toBe('This person loses any permission that came only from “ZZ Coordinators”.')
  })

  it('sends the chosen row to the action and closes on success', async () => {
    const action = vi.fn(async () => undefined)
    const result = await confirmWith(action, { override_id: 'o1', user_id: 'u1', permission: 'p' })()
    expect(result).toBeUndefined()
    const fd = (action.mock.calls[0] as unknown as [FormData])[0]
    expect(Object.fromEntries(fd.entries())).toEqual({ override_id: 'o1', user_id: 'u1', permission: 'p' })
  })

  it('keeps the dialog open with the action’s message', async () => {
    const result = await confirmWith(async () => ({ error: 'Couldn’t save the change.' }), { id: '1' })()
    expect(result).toEqual({ error: 'Couldn’t save the change.' })
  })

  it('shows a plain message when the server can’t be reached', async () => {
    const result = await confirmWith(async () => { throw new Error('offline') }, { id: '1' })()
    expect(result?.error).toMatch(/Couldn’t reach the server/)
  })

  it('waits (no error) while a redirecting action changes the page', async () => {
    const redirect = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/super-admin/permissions/groups;307;' })
    expect(isNextRedirect(redirect)).toBe(true)
    const outcome = await Promise.race([
      confirmWith(async () => { throw redirect }, { group_id: 'g1' })().then(() => 'settled'),
      new Promise(r => setTimeout(() => r('pending'), 20)),
    ])
    expect(outcome).toBe('pending')
  })
})

describe('a person’s access by module', () => {
  const catalog = [
    { key: 'b', label: 'B perm', category: 'Community & Gatekeeper Management', display_order: 2, restricted_to: null },
    { key: 'a', label: 'A perm', category: 'Community & Gatekeeper Management', display_order: 1, restricted_to: null },
    { key: 'c', label: 'C perm', category: 'Certifications', display_order: 1, restricted_to: 'super_admin' },
  ]
  it('groups in catalog order and names the deciding layer', () => {
    const modules = groupAccess([
      { permission: 'b', is_enabled: true, source: 'group', source_detail: { allowing_groups: [{ id: 'g', name: 'ZZ Coordinators' }] } },
      { permission: 'a', is_enabled: false, source: 'individual', source_detail: null },
      { permission: 'c', is_enabled: false, source: 'role', source_detail: null },
      { permission: 'zz_unknown', is_enabled: true, source: 'delegated', source_detail: null },
    ], catalog, 'champion')
    expect(modules.map(m => m.title)).toEqual(['Certifications', 'Community & Gatekeeper Management', 'Other'])
    expect(modules[1].items.map(i => [i.label, i.allowed, i.why])).toEqual([
      ['A perm', false, 'Individual exception'],
      ['B perm', true, 'Group · ZZ Coordinators'],
    ])
    expect(modules[0].items[0]).toMatchObject({ superAdminOnly: true, why: 'Default · Champion' })
    expect(modules[2].items[0]).toMatchObject({ label: 'zz_unknown', source: 'delegated', why: 'Borrowed through a delegation' })
  })
})
