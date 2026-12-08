import { describe, expect, it } from 'vitest'
import {
  DELEGATION_ACTIVATED,
  DELEGATION_EXPIRED,
  dueDelegationEvents,
  loggedKey,
  type DelegationForEvents,
} from './delegations-events'

// Story 9.4 Scenario 05: which "activated" / "expired" entries a run writes.
// Made-up delegations. Dates are Sri Lanka whole days: start 00:00 (18:30 UTC
// the day before), end 23:59:59 (18:29:59 UTC).
const NOW = new Date('2030-01-15T19:00:00.000Z') // the daily run, 00:30 Sri Lanka time on 16 Jan

function delegation(over: Partial<DelegationForEvents> = {}): DelegationForEvents {
  return {
    id: 'd1',
    delegator_id: 'u-delegator',
    delegate_id: 'u-delegate',
    starts_at: '2030-01-14T18:30:00.000Z', // 15 Jan 00:00 Sri Lanka
    ends_at: '2030-01-20T18:29:59.000Z', // 20 Jan 23:59:59 Sri Lanka
    ended_early_at: null,
    created_at: '2030-01-10T03:00:00.000Z',
    delegator: { role: 'champion', is_active: true },
    ...over,
  }
}
const none = new Set<string>()
const actions = (rows: DelegationForEvents[], logged = none, now = NOW) =>
  dueDelegationEvents(rows, logged, now).map(e => `${e.entity_id}:${e.details.event}`)

describe('dueDelegationEvents', () => {
  it('logs activation once the start has passed, with delegator, delegate, role, period and time', () => {
    const [entry] = dueDelegationEvents([delegation()], none, NOW)
    expect(entry).toEqual({
      action: DELEGATION_ACTIVATED,
      entity_type: 'role_delegation',
      entity_id: 'd1',
      details: {
        event: 'activated',
        delegator_id: 'u-delegator',
        delegate_id: 'u-delegate',
        role_delegated: 'champion',
        starts_at: '2030-01-14T18:30:00.000Z',
        ends_at: '2030-01-20T18:29:59.000Z',
        occurred_at: '2030-01-14T18:30:00.000Z',
      },
    })
  })

  it('logs nothing for a delegation that hasn’t started', () => {
    expect(actions([delegation({ starts_at: '2030-01-16T18:30:00.000Z', ends_at: '2030-01-20T18:29:59.000Z' })])).toEqual([])
  })

  it('logs expiry once the end has passed, with the end as the time', () => {
    const rows = [delegation({ starts_at: '2030-01-11T18:30:00.000Z', ends_at: '2030-01-15T18:29:59.000Z' })]
    const due = dueDelegationEvents(rows, new Set([loggedKey('d1', DELEGATION_ACTIVATED)]), NOW)
    expect(due.map(e => e.action)).toEqual([DELEGATION_EXPIRED])
    expect(due[0].details.occurred_at).toBe('2030-01-15T18:29:59.000Z')
    expect(due[0].details.role_delegated).toBe('champion')
  })

  it('writes both, oldest first, when start and end were both missed', () => {
    const rows = [delegation({ starts_at: '2030-01-12T18:30:00.000Z', ends_at: '2030-01-13T18:29:59.000Z' })]
    expect(actions(rows)).toEqual(['d1:activated', 'd1:expired'])
  })

  it('is idempotent: never the same event twice', () => {
    const rows = [delegation({ starts_at: '2030-01-12T18:30:00.000Z', ends_at: '2030-01-13T18:29:59.000Z' })]
    const first = dueDelegationEvents(rows, none, NOW)
    const logged = new Set(first.map(e => loggedKey(e.entity_id, e.action)))
    expect(dueDelegationEvents(rows, logged, NOW)).toEqual([])
    // A later run still adds nothing.
    expect(dueDelegationEvents(rows, logged, new Date('2030-01-16T19:00:00.000Z'))).toEqual([])
  })

  it('does not log expiry for a delegation ended early (it already has an "ended" entry)', () => {
    const rows = [delegation({
      starts_at: '2030-01-11T18:30:00.000Z', ends_at: '2030-01-15T18:29:59.000Z',
      ended_early_at: '2030-01-13T08:00:00.000Z',
    })]
    expect(actions(rows)).toEqual(['d1:activated'])
  })

  it('logs nothing for one ended before it started', () => {
    const rows = [delegation({ ended_early_at: '2030-01-12T08:00:00.000Z' })]
    expect(actions(rows)).toEqual([])
  })

  it('created part-way through: activation is logged at creation, not at the earlier start', () => {
    const rows = [delegation({ starts_at: '2030-01-14T18:30:00.000Z', created_at: '2030-01-15T05:00:00.000Z' })]
    expect(dueDelegationEvents(rows, none, NOW)[0].details.occurred_at).toBe('2030-01-15T05:00:00.000Z')
  })

  it('created after its own end: never in force, nothing logged', () => {
    const rows = [delegation({ starts_at: '2030-01-11T18:30:00.000Z', ends_at: '2030-01-13T18:29:59.000Z', created_at: '2030-01-15T05:00:00.000Z' })]
    expect(actions(rows)).toEqual([])
  })

  it('skips a delegator deactivated without the delegation being ended (when access stopped is unknown)', () => {
    expect(actions([delegation({ delegator: { role: 'champion', is_active: false } })])).toEqual([])
    expect(actions([delegation({ delegator: null })])).toEqual([])
  })

  it('still logs the activation when the delegation was ended because the delegator was deactivated', () => {
    const rows = [delegation({ ended_early_at: '2030-01-15T10:00:00.000Z', delegator: { role: 'champion', is_active: false } })]
    expect(actions(rows)).toEqual(['d1:activated'])
  })

  it('only looks back 7 days, so old delegations don’t flood the history', () => {
    const old = delegation({ id: 'old', starts_at: '2029-12-01T18:30:00.000Z', ends_at: '2029-12-05T18:29:59.000Z', created_at: '2029-11-30T00:00:00.000Z' })
    const recent = delegation({ id: 'recent', starts_at: '2030-01-09T18:30:00.000Z', ends_at: '2030-01-12T18:29:59.000Z', created_at: '2030-01-01T00:00:00.000Z' })
    expect(actions([old, recent])).toEqual(['recent:activated', 'recent:expired'])
  })

  it('a start older than the window with an end inside it: only the expiry is logged', () => {
    const rows = [delegation({ starts_at: '2030-01-01T18:30:00.000Z', ends_at: '2030-01-14T18:29:59.000Z', created_at: '2029-12-20T00:00:00.000Z' })]
    expect(actions(rows)).toEqual(['d1:expired'])
  })

  it('ignores rows with unreadable dates', () => {
    expect(actions([delegation({ starts_at: 'not a date' })])).toEqual([])
  })

  it('logs the role delegated as it is now for each delegator', () => {
    const sa = delegation({ id: 'sa', delegator: { role: 'super_admin', is_active: true } })
    expect(dueDelegationEvents([sa], none, NOW)[0].details.role_delegated).toBe('super_admin')
  })
})
