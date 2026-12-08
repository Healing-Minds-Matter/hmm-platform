import { beforeEach, describe, expect, it, vi } from 'vitest'

// Story 9.4 Scenario 05: the daily job writes "activated" / "expired" entries
// once each, as the system (no actor), and changes nothing else. Fake database
// with made-up delegations.
const db = vi.hoisted(() => ({
  delegations: [] as Record<string, unknown>[],
  audit: [] as Record<string, unknown>[],
  delegationQuery: null as null | { lte: [string, string]; or: string },
  failInsert: false,
  writesToOtherTables: [] as string[],
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === 'role_delegations') {
        return {
          select: () => ({
            lte: (col: string, val: string) => ({
              or: async (filter: string) => {
                db.delegationQuery = { lte: [col, val], or: filter }
                return { data: db.delegations, error: null }
              },
            }),
          }),
          update: () => { db.writesToOtherTables.push(table); return {} },
        }
      }
      if (table === 'audit_logs') {
        return {
          select: () => ({
            eq: (_c: string, entityType: string) => ({
              in: (_a: string, acts: string[]) => ({
                in: async (_e: string, ids: string[]) => ({
                  data: db.audit.filter(a => a.entity_type === entityType && acts.includes(a.action as string) && ids.includes(a.entity_id as string)),
                  error: null,
                }),
              }),
            }),
          }),
          insert: async (rows: Record<string, unknown>[]) => {
            if (db.failInsert) return { error: { message: 'boom' } }
            db.audit.push(...rows)
            return { error: null }
          },
        }
      }
      db.writesToOtherTables.push(table)
      return {}
    },
  }),
}))

import { logDelegationTimeEvents } from './delegations.server'

const NOW = new Date('2030-01-15T19:00:00.000Z')
const row = (over: Record<string, unknown> = {}) => ({
  id: 'd1', delegator_id: 'u1', delegate_id: 'u2',
  starts_at: '2030-01-12T18:30:00.000Z', ends_at: '2030-01-13T18:29:59.000Z',
  ended_early_at: null, created_at: '2030-01-10T00:00:00.000Z',
  delegator: [{ role: 'champion', is_active: true }], // embedded relation as Supabase may return it
  ...over,
})

beforeEach(() => {
  db.delegations = []
  db.audit = []
  db.delegationQuery = null
  db.failInsert = false
  db.writesToOtherTables = []
})

describe('logDelegationTimeEvents', () => {
  it('writes activated and expired entries as the system, with the role delegated', async () => {
    db.delegations = [row()]
    expect(await logDelegationTimeEvents(NOW)).toEqual({ activated: 1, expired: 1 })
    expect(db.audit.map(a => a.action)).toEqual(['role_delegation.activated', 'role_delegation.expired'])
    for (const a of db.audit) {
      expect(a.actor_id).toBeNull()
      expect(a.entity_type).toBe('role_delegation')
      expect(a.entity_id).toBe('d1')
      expect(a.details).toMatchObject({ delegator_id: 'u1', delegate_id: 'u2', role_delegated: 'champion' })
    }
  })

  it('running again writes nothing (idempotent)', async () => {
    db.delegations = [row()]
    await logDelegationTimeEvents(NOW)
    expect(await logDelegationTimeEvents(NOW)).toEqual({ activated: 0, expired: 0 })
    expect(db.audit).toHaveLength(2)
  })

  it('looks only at delegations that started by now and touched the last 7 days', async () => {
    await logDelegationTimeEvents(NOW)
    expect(db.delegationQuery?.lte).toEqual(['starts_at', NOW.toISOString()])
    const since = '2030-01-08T19:00:00.000Z'
    expect(db.delegationQuery?.or).toBe(`starts_at.gte.${since},ends_at.gte.${since},created_at.gte.${since}`)
  })

  it('never changes a delegation or anything but the audit log (access still follows the dates)', async () => {
    db.delegations = [row(), row({ id: 'd2', ended_early_at: '2030-01-13T00:00:00.000Z' })]
    await logDelegationTimeEvents(NOW)
    expect(db.writesToOtherTables).toEqual([])
  })

  it('fails loudly when the entries can’t be written, so the cron reports it', async () => {
    db.delegations = [row()]
    db.failInsert = true
    await expect(logDelegationTimeEvents(NOW)).rejects.toThrow(/audit insert/)
  })

  it('does nothing when there are no delegations', async () => {
    expect(await logDelegationTimeEvents(NOW)).toEqual({ activated: 0, expired: 0 })
    expect(db.audit).toEqual([])
  })
})
