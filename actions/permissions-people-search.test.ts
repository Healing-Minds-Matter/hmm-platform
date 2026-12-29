import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDb, fakeClient, type FakeDb } from '@/lib/testing/fake-supabase'

// HMM-632: the Permissions pickers search people on the server as you type
// (name or email, at most 25), instead of loading everyone in one request,
// which stopped at 1,000 people. Super Admins only, as every action here.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const CLUB_A = id(901), CLUB_B = id(902), GROUP = id(700)
const SA = id(1), CH_A = id(2), CH_A2 = id(3), CH_B = id(4), GK_A = id(5), GK_OFF = id(6)

const h = vi.hoisted(() => ({ db: null as unknown as FakeDb, me: null as string | null }))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient(h.db, 'user', h.me) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeClient(h.db, 'admin') }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`) }) }))

import { searchDelegatesAction, searchGroupCandidatesAction, searchPermissionPeopleAction } from '@/actions/permissions'

const names = (people: { full_name: string }[]) => people.map(p => p.full_name).sort()

beforeEach(() => {
  h.me = SA
  const p = (pid: string, full_name: string, role: string, club_id: string | null, is_active = true) =>
    ({ id: pid, full_name, email: `${full_name.split(' ')[1].toLowerCase()}@example.com`, role, club_id, is_active })
  h.db = createFakeDb({
    profiles: [
      p(SA, 'ZZ Sam Admin', 'super_admin', null), p(CH_A, 'ZZ Ana Perera', 'champion', CLUB_A), p(CH_A2, 'ZZ Ben Silva', 'champion', CLUB_A),
      p(CH_B, 'ZZ Cara Other', 'champion', CLUB_B), p(GK_A, 'ZZ Dan Keeper', 'gatekeeper', CLUB_A), p(GK_OFF, 'ZZ Eve Gone', 'gatekeeper', CLUB_A, false),
    ],
    group_members: [{ group_id: GROUP, user_id: CH_A }],
  })
})

describe('searchPermissionPeopleAction', () => {
  it('active Champions and Gatekeepers only, by name or email', async () => {
    expect(names(await searchPermissionPeopleAction(''))).toEqual(['ZZ Ana Perera', 'ZZ Ben Silva', 'ZZ Cara Other', 'ZZ Dan Keeper'])
    expect(names(await searchPermissionPeopleAction('ben'))).toEqual(['ZZ Ben Silva'])
    expect(names(await searchPermissionPeopleAction('dan@example'))).toEqual(['ZZ Dan Keeper'])
  })
  it('at most 25 at a time, and the typed text is plain text', async () => {
    for (let i = 0; i < 30; i++) h.db.tables.profiles.push({ id: id(100 + i), full_name: `ZZ Many ${i}`, email: `m${i}@example.com`, role: 'gatekeeper', club_id: CLUB_A, is_active: true })
    expect(await searchPermissionPeopleAction('many')).toHaveLength(25)
    expect(await searchPermissionPeopleAction('50%_off')).toEqual([])
  })
  it('refused for anyone but a Super Admin', async () => {
    h.me = CH_A
    await expect(searchPermissionPeopleAction('')).rejects.toThrow()
  })
})

describe('searchDelegatesAction (HMM-624 rule, applied on the server)', () => {
  it('only the same role in the same club, never the delegator', async () => {
    expect(names(await searchDelegatesAction(CH_A, ''))).toEqual(['ZZ Ben Silva'])
    expect(names(await searchDelegatesAction(GK_A, ''))).toEqual([])
  })
  it('everyone until a delegator is picked; nobody for an unknown one', async () => {
    expect(await searchDelegatesAction(null, 'cara')).toHaveLength(1)
    expect(await searchDelegatesAction('not-an-id', '')).toEqual([])
    expect(await searchDelegatesAction(id(999), '')).toEqual([])
  })
})

describe('searchGroupCandidatesAction', () => {
  it('leaves out people already in the group', async () => {
    expect(names(await searchGroupCandidatesAction(GROUP, ''))).toEqual(['ZZ Ben Silva', 'ZZ Cara Other', 'ZZ Dan Keeper'])
    expect(await searchGroupCandidatesAction(GROUP, 'ana')).toEqual([])
  })
  it('refused for anyone but a Super Admin', async () => {
    h.me = GK_A
    await expect(searchGroupCandidatesAction(GROUP, '')).rejects.toThrow()
  })
})
