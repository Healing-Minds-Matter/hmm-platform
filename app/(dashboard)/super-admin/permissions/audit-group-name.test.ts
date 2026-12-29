// HMM-561: permission audit entries name the group (Story 9.3 Scenario 05).
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { auditGroupIds, describeAudit } from './permissions-view'

const names = new Map([['u1', 'ZZ Champion A2']])
const labels = new Map([['publish_club_announcements', 'Publish Club Announcements']])

describe('describeAudit names the group', () => {
  it('member added/removed: group, then person', () => {
    expect(describeAudit('permission_group.member_added', { user_id: 'u1' }, names, labels, 'ZZ Group Deny')).toBe('“ZZ Group Deny” · ZZ Champion A2')
    expect(describeAudit('permission_group.member_removed', { user_id: 'u1' }, names, labels, 'ZZ Group Deny')).toBe('“ZZ Group Deny” · ZZ Champion A2')
  })

  it('permission changed: group, then the change', () => {
    expect(describeAudit('permission_group.permission_updated', { permission: 'publish_club_announcements', new_setting: 'deny' }, names, labels, 'ZZ Group Deny'))
      .toBe('“ZZ Group Deny” · Publish Club Announcements → Deny')
  })

  it('archived: just the group', () => {
    expect(describeAudit('permission_group.archived', null, names, labels, 'ZZ Group Allow')).toBe('“ZZ Group Allow”')
  })

  it('created keeps its own name (from details), not doubled', () => {
    expect(describeAudit('permission_group.created', { name: 'ZZ Group Allow' }, names, labels, 'ZZ Group Allow')).toBe('“ZZ Group Allow”')
  })

  it('a group that can no longer be found reads "a removed group", never an id', () => {
    expect(describeAudit('permission_group.member_added', { user_id: 'u1' }, names, labels, null)).toBe('a removed group · ZZ Champion A2')
  })

  it('without a lookup, entries read as before', () => {
    expect(describeAudit('permission_group.member_added', { user_id: 'u1' }, names, labels)).toBe('ZZ Champion A2')
    expect(describeAudit('permission_group.archived', null, names, labels)).toBe('Group archived')
  })

  it('other entries are unchanged', () => {
    expect(describeAudit('permission.individual_exception_revoked', { user_id: 'u1', permission: 'publish_club_announcements' }, names, labels, 'ignored'))
      .toBe('ZZ Champion A2 · Publish Club Announcements exception removed')
  })
})

describe('auditGroupIds', () => {
  it('collects entity ids of group entries only, once each', () => {
    expect(auditGroupIds([
      { action: 'permission_group.member_added', entity_id: 'g1' },
      { action: 'permission_group.archived', entity_id: 'g1' },
      { action: 'permission_group.created', entity_id: 'g2' },
      { action: 'permission.role_default_updated', entity_id: 'x' },
      { action: 'permission_group.member_removed', entity_id: null },
    ])).toEqual(['g1', 'g2'])
  })
})

describe('audit page', () => {
  it('reads entity_id and looks the groups up', () => {
    const src = readFileSync('app/(dashboard)/super-admin/permissions/audit/page.tsx', 'utf8')
    expect(src).toContain("'id, action, entity_id, details, created_at")
    expect(src).toContain("from('permission_groups').select('id, name').in('id', groupIds)")
  })
})
