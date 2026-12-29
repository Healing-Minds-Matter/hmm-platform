import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDb, fakeClient, type FakeDb } from '@/lib/testing/fake-supabase'

// HMM-624 (Tech Lead review W7): a delegation only joins a Super Admin with
// another active Super Admin, or people with the same role in the same club.
// Moving someone to another club ends the delegations they are part of.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const CLUB_A = id(901), CLUB_B = id(902)
const SA = id(1), SA2 = id(2), SA_OFF = id(3)
const CH_A = id(10), CH_A2 = id(11), CH_A_OFF = id(12), CH_B = id(13)
const GK_A = id(20), GK_A2 = id(21)

const h = vi.hoisted(() => ({ db: null as unknown as FakeDb }))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient(h.db, 'user', SA) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeClient(h.db, 'admin') }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('@/lib/email-change.server', () => ({ isEmailAvailable: vi.fn(async () => true), requestAccountEmailChange: vi.fn() }))
vi.mock('@/lib/phone-uniqueness.server', () => ({
  checkPhoneAvailable: vi.fn(async () => null),
  describePhoneDbError: vi.fn(() => null),
  findPhoneClash: vi.fn(() => null),
  loadPhoneOwners: vi.fn(async () => []),
  phoneChanged: vi.fn(() => false),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('NEXT_REDIRECT') }) }))

import { createDelegationAction } from '@/actions/permissions'
import { reactivateChampionAction, updateChampionAction } from '@/actions/champions'
import { updateGatekeeperAction } from '@/actions/gatekeepers'
import { writeAuditLog } from '@/lib/audit'

const form = (f: Record<string, string>) => { const d = new FormData(); for (const [k, v] of Object.entries(f)) d.set(k, v); return d }
const future = new Date(Date.now() + 7 * 864e5).toISOString()
const past = new Date(Date.now() - 864e5).toISOString()

beforeEach(() => {
  vi.mocked(writeAuditLog).mockReset()
  const p = (pid: string, name: string, role: string, club_id: string | null, is_active = true) =>
    ({ id: pid, full_name: name, email: `${pid}@example.com`, phone: '+94771234567', role, club_id, is_active, version: 1, deactivated_club_id: null })
  h.db = createFakeDb({
    clubs: [{ id: CLUB_A, name: 'ZZ Club A', is_active: true }, { id: CLUB_B, name: 'ZZ Club B', is_active: true }],
    profiles: [
      p(SA, 'ZZ Super One', 'super_admin', null), p(SA2, 'ZZ Super Two', 'super_admin', null), p(SA_OFF, 'ZZ Super Off', 'super_admin', null, false),
      p(CH_A, 'ZZ Champ A', 'champion', CLUB_A), p(CH_A2, 'ZZ Champ A Two', 'champion', CLUB_A),
      p(CH_A_OFF, 'ZZ Champ A Off', 'champion', CLUB_A, false), p(CH_B, 'ZZ Champ B', 'champion', CLUB_B),
      p(GK_A, 'ZZ Keeper A', 'gatekeeper', CLUB_A), p(GK_A2, 'ZZ Keeper A Two', 'gatekeeper', CLUB_A),
    ],
    role_delegations: [],
  }, { cert_can: () => ({ data: true, error: null }) })
})

const inserted = () => h.db.writes.filter(w => w.table === 'role_delegations' && w.op === 'insert')
const create = (delegator: string, delegate: string) =>
  createDelegationAction(null, form({ delegator_id: delegator, delegate_id: delegate, starts_at: '2030-01-01', ends_at: '2030-01-10' }))

describe('createDelegationAction: same club, same role (HMM-624)', () => {
  it('Champion covered by an active Champion in the same club → saved', async () => {
    expect(await create(CH_A, CH_A2)).toEqual({ success: true })
    expect(inserted()).toHaveLength(1)
  })

  it('Gatekeeper covered by an active Gatekeeper in the same club → saved', async () => {
    expect(await create(GK_A, GK_A2)).toEqual({ success: true })
  })

  it('Champion from another club → refused on the covering-person field', async () => {
    expect((await create(CH_A, CH_B))?.fieldErrors).toEqual({ delegate_id: 'The covering person must be an active Champion in the same club.' })
    expect(inserted()).toEqual([])
  })

  it('someone with another role in the same club → refused', async () => {
    expect((await create(CH_A, GK_A))?.fieldErrors).toEqual({ delegate_id: 'The covering person must be an active Champion in the same club.' })
    expect((await create(GK_A, CH_A))?.fieldErrors).toEqual({ delegate_id: 'The covering person must be an active Gatekeeper in the same club.' })
    expect(inserted()).toEqual([])
  })

  it('Super Admin covered by another active Super Admin → saved', async () => {
    expect(await create(SA, SA2)).toEqual({ success: true })
  })

  it('Super Admin covered by a Champion → refused', async () => {
    expect((await create(SA, CH_A))?.fieldErrors).toEqual({ delegate_id: 'A Super Admin can only be covered by another active Super Admin.' })
    expect((await create(CH_A, SA))?.fieldErrors).toEqual({ delegate_id: 'The covering person must be an active Champion in the same club.' })
    expect(inserted()).toEqual([])
  })

  it('an inactive covering person → refused', async () => {
    expect((await create(CH_A, CH_A_OFF))?.fieldErrors).toEqual({ delegate_id: 'The covering person must be an active Champion in the same club.' })
    expect((await create(SA, SA_OFF))?.fieldErrors).toEqual({ delegate_id: 'A Super Admin can only be covered by another active Super Admin.' })
    expect(inserted()).toEqual([])
  })

  it('a covering person who doesn’t exist → refused', async () => {
    expect((await create(CH_A, id(999)))?.fieldErrors).toEqual({ delegate_id: 'The covering person must be an active Champion in the same club.' })
    expect(inserted()).toEqual([])
  })

  it('the database refuses the pair (moved meanwhile) → the same field error, no raw text', async () => {
    h.db.writeErrors.role_delegations = { code: '23514', message: 'trigger said no' }
    const result = await create(CH_A, CH_A2)
    expect(result?.fieldErrors).toEqual({ delegate_id: 'The covering person must be an active Champion in the same club.' })
    expect(JSON.stringify(result)).not.toContain('trigger said no')
  })
})

describe('moving someone to another club ends their delegations (HMM-624)', () => {
  const seed = () => {
    h.db.tables.role_delegations = [
      { id: 'd-gave', delegator_id: CH_A, delegate_id: CH_A2, starts_at: past, ends_at: future, ended_early_at: null, ended_reason: null },
      { id: 'd-covers', delegator_id: CH_A2, delegate_id: CH_A, starts_at: past, ends_at: future, ended_early_at: null, ended_reason: null },
      { id: 'd-over', delegator_id: CH_A, delegate_id: CH_A2, starts_at: past, ends_at: past, ended_early_at: null, ended_reason: null },
      { id: 'd-gk', delegator_id: GK_A, delegate_id: GK_A2, starts_at: past, ends_at: future, ended_early_at: null, ended_reason: null },
    ]
  }
  const d = (key: string) => h.db.tables.role_delegations.find(r => r.id === key)!
  const editChampion = (club_id: string) => updateChampionAction(null, form({
    champion_id: CH_A, version: '1', full_name: 'ZZ Champ A', email: `${CH_A}@example.com`, phone: '+94771234567', club_id,
  }))

  it('Champion moved: delegations they gave or cover end, others stay', async () => {
    seed()
    expect(await editChampion(CLUB_B)).toMatchObject({ success: true })
    expect(d('d-gave').ended_early_at).toEqual(expect.any(String))
    expect(d('d-covers').ended_early_at).toEqual(expect.any(String))
    expect(d('d-over').ended_early_at).toBeNull()
    expect(d('d-gk').ended_early_at).toBeNull()
  })

  it('each ended delegation gets an audit entry with the real caller', async () => {
    seed()
    await editChampion(CLUB_B)
    const entries = vi.mocked(writeAuditLog).mock.calls.map(c => c[0]).filter(e => e.action === 'role_delegation.ended_club_or_role_changed')
    expect(entries.map(e => e.entityId).sort()).toEqual(['d-covers', 'd-gave'])
    expect(entries.every(e => e.actorId === SA && e.details?.moved_user_id === CH_A)).toBe(true)
  })

  it('Champion saved in the same club: nothing ends', async () => {
    seed()
    expect(await editChampion(CLUB_A)).toMatchObject({ success: true })
    expect(d('d-gave').ended_early_at).toBeNull()
    expect(d('d-covers').ended_early_at).toBeNull()
  })

  it('Champion reactivated into another club: delegations they are part of end', async () => {
    seed()
    expect(await reactivateChampionAction(null, form({ champion_id: CH_A, club_id: CLUB_B }))).toEqual({ success: true })
    expect(d('d-covers').ended_early_at).toEqual(expect.any(String))
  })

  it('Gatekeeper moved: their delegation ends', async () => {
    seed()
    const result = await updateGatekeeperAction(null, form({
      gatekeeper_id: GK_A, version: '1', full_name: 'ZZ Keeper A', email: `${GK_A}@example.com`, phone: '+94771234567', preferred_language: 'en', club_id: CLUB_B,
    }))
    expect(result).toMatchObject({ success: true })
    expect(d('d-gk').ended_early_at).toEqual(expect.any(String))
    expect(d('d-gave').ended_early_at).toBeNull()
  })
})
