import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDb, fakeClient, type FakeDb } from '@/lib/testing/fake-supabase'

// HMM-165 (Story 9.4): deactivating a Gatekeeper ends any handover they gave,
// the same as for a Champion, and records it in the audit log.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const CLUB = id(901), SA = id(1), GK = id(3), OTHER = id(4), DELEGATE = id(5)

const h = vi.hoisted(() => ({ db: null as unknown as FakeDb }))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient(h.db, 'user', SA) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeClient(h.db, 'admin') }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('NEXT_REDIRECT') }) }))

import { deactivateGatekeeperAction } from '@/actions/gatekeepers'
import { writeAuditLog } from '@/lib/audit'

const form = (f: Record<string, string>) => { const d = new FormData(); for (const [k, v] of Object.entries(f)) d.set(k, v); return d }
const future = new Date(Date.now() + 7 * 864e5).toISOString()
const past = new Date(Date.now() - 864e5).toISOString()

beforeEach(() => {
  vi.mocked(writeAuditLog).mockReset()
  const p = (pid: string, role: string) => ({ id: pid, role, club_id: role === 'super_admin' ? null : CLUB, is_active: true, version: 1 })
  h.db = createFakeDb({
    clubs: [{ id: CLUB, name: 'A', is_active: true }],
    profiles: [p(SA, 'super_admin'), p(GK, 'gatekeeper'), p(OTHER, 'gatekeeper'), p(DELEGATE, 'gatekeeper')],
    role_delegations: [
      { id: 'd-live', delegator_id: GK, delegate_id: DELEGATE, starts_at: past, ends_at: future, ended_early_at: null },
      { id: 'd-over', delegator_id: GK, delegate_id: DELEGATE, starts_at: past, ends_at: past, ended_early_at: null },
      { id: 'd-other', delegator_id: OTHER, delegate_id: DELEGATE, starts_at: past, ends_at: future, ended_early_at: null },
    ],
  }, { cert_can: () => ({ data: true, error: null }) })
})

const delegation = (key: string) => h.db.tables.role_delegations.find(d => d.id === key)!

describe('Deactivating a Gatekeeper (HMM-165)', () => {
  it('ends the handover they gave, and only theirs', async () => {
    expect(await deactivateGatekeeperAction(null, form({ gatekeeper_id: GK }))).toEqual({ success: true })
    expect(delegation('d-live')).toMatchObject({ ended_reason: 'delegator_deactivated' })
    expect(delegation('d-live').ended_early_at).toEqual(expect.any(String))
    expect(delegation('d-over').ended_early_at).toBeNull()
    expect(delegation('d-other').ended_early_at).toBeNull()
  })

  it('records the ended handover in the audit log', async () => {
    await deactivateGatekeeperAction(null, form({ gatekeeper_id: GK }))
    expect(vi.mocked(writeAuditLog).mock.calls.map(c => c[0])).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'gatekeeper.deactivated', entityId: GK }),
      expect.objectContaining({
        action: 'role_delegation.ended_delegator_deactivated', entityId: GK,
        details: expect.objectContaining({ ended_delegation_ids: ['d-live'], delegate_ids: [DELEGATE], role_delegated: 'gatekeeper' }),
      }),
    ]))
  })
})
