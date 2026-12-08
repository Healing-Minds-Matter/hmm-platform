import { describe, expect, it } from 'vitest'
import { delegationPeopleIds, describeDelegationEntry } from './delegations-audit'

// Story 9.4 Sc05: delegation entries on Permissions → Audit History. Made-up people.
const names = new Map([['u1', 'ZZ Test Delegator'], ['u2', 'ZZ Test Delegate'], ['u3', 'ZZ Test Second']])
const base = {
  delegator_id: 'u1', delegate_id: 'u2', role_delegated: 'champion',
  starts_at: '2030-01-14T18:30:00.000Z', ends_at: '2030-01-20T18:29:59.000Z',
}

describe('describeDelegationEntry', () => {
  it('activated: names, role, period (Sri Lanka days) and when it started', () => {
    expect(describeDelegationEntry('role_delegation.activated', { ...base, event: 'activated', occurred_at: base.starts_at }, names))
      .toBe('ZZ Test Delegator → ZZ Test Delegate · Champion role · 15 Jan 2030 – 20 Jan 2030 · started 15 Jan 2030, 12:00 am')
  })

  it('expired: says when it expired', () => {
    expect(describeDelegationEntry('role_delegation.expired', { ...base, event: 'expired', occurred_at: base.ends_at }, names))
      .toMatch(/· expired 20 Jan 2030, 11:59 pm$/)
  })

  it('older created entries without a role still read well', () => {
    const old: Record<string, unknown> = { ...base }
    delete old.role_delegated
    expect(describeDelegationEntry('role_delegation.created', old, names)).toBe('ZZ Test Delegator → ZZ Test Delegate · 15 Jan 2030 – 20 Jan 2030')
  })

  it('delegator deactivated: lists every delegate', () => {
    const d = { delegator_id: 'u1', delegate_ids: ['u2', 'u3'], ended_delegation_ids: ['a', 'b'], role_delegated: 'champion' }
    expect(describeDelegationEntry('role_delegation.ended_delegator_deactivated', d, names))
      .toBe('ZZ Test Delegator → ZZ Test Delegate, ZZ Test Second · Champion role')
  })

  it('an unknown person is not shown by id', () => {
    expect(describeDelegationEntry('role_delegation.created', { ...base, delegate_id: 'gone' }, names)).toContain('→ a removed user')
  })
})

describe('delegationPeopleIds', () => {
  it('collects delegators and delegates from delegation entries only', () => {
    expect(delegationPeopleIds([
      { action: 'role_delegation.created', details: { delegator_id: 'u1', delegate_id: 'u2' } },
      { action: 'role_delegation.ended_delegator_deactivated', details: { delegator_id: 'u1', delegate_ids: ['u3'] } },
      { action: 'permission_group.member_added', details: { user_id: 'u9' } },
      { action: 'role_delegation.expired', details: null },
    ]).sort()).toEqual(['u1', 'u2', 'u3'])
  })
})
