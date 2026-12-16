import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDb, fakeClient, type FakeDb } from '@/lib/testing/fake-supabase'

// HMM-497: six permission actions used to return nothing when a save failed,
// so the page couldn't tell success from failure. Each must now answer
// { success: true } only for a confirmed save, and { error } in plain English
// for a bad id, a caller who isn't allowed, a database error, or a save that
// matched no row. Archive still redirects on success.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const CLUB = id(901), SA = id(1), SA_OFF = id(2), CH = id(3), GK = id(4), MISSING = id(999)
const GROUP = id(700), OVERRIDE = id(710), DELEGATION = id(720)
const KEY = 'view_event_calendar'

const h = vi.hoisted(() => ({ db: null as unknown as FakeDb, me: null as string | null }))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient(h.db, 'user', h.me) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeClient(h.db, 'admin') }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`) }) }))

import { revalidatePath } from 'next/cache'
import {
  addGroupMemberAction, archiveGroupAction, endDelegationAction, removeGroupMemberAction,
  revokeIndividualExceptionAction, setGroupPermissionAction, type PermissionSaveResult,
} from '@/actions/permissions'

type Fields = Record<string, string>
type Action = (fd: FormData) => Promise<PermissionSaveResult>
const form = (f: Fields) => { const d = new FormData(); for (const [k, v] of Object.entries(f)) d.set(k, v); return d }
const writes = () => h.db.writes.filter(w => !w.table.startsWith('rpc:'))
const RAW = 'new row violates row-level security policy'

beforeEach(() => {
  h.me = SA
  vi.mocked(revalidatePath).mockClear()
  const p = (pid: string, role: string, club_id: string | null, is_active = true) => ({ id: pid, role, club_id, is_active, full_name: 'X' })
  h.db = createFakeDb({
    profiles: [p(SA, 'super_admin', null), p(SA_OFF, 'super_admin', null, false), p(CH, 'champion', CLUB), p(GK, 'gatekeeper', CLUB)],
    role_overrides: [{ id: OVERRIDE, user_id: GK, permission: KEY, is_enabled: false }],
    permission_groups: [{ id: GROUP, name: 'Leads', is_active: true }],
    group_members: [{ id: 'gm-1', group_id: GROUP, user_id: GK }],
    group_permissions: [{ id: 'gp-1', group_id: GROUP, permission: KEY, is_enabled: true }],
    role_delegations: [{ id: DELEGATION, delegator_id: CH, delegate_id: GK, ended_early_at: null }],
  })
})

type Case = { name: string; action: Action; table: string; ok: Fields; bad: Fields[] }
const CASES: Case[] = [
  { name: 'revokeIndividualExceptionAction', action: revokeIndividualExceptionAction, table: 'role_overrides', ok: { override_id: OVERRIDE }, bad: [{ override_id: 'nope' }, {}] },
  { name: 'endDelegationAction', action: endDelegationAction, table: 'role_delegations', ok: { delegation_id: DELEGATION }, bad: [{ delegation_id: 'nope' }, {}] },
  { name: 'archiveGroupAction', action: archiveGroupAction, table: 'permission_groups', ok: { group_id: GROUP }, bad: [{ group_id: 'nope' }, {}] },
  { name: 'addGroupMemberAction', action: addGroupMemberAction, table: 'group_members', ok: { group_id: GROUP, user_id: CH }, bad: [{ group_id: 'nope', user_id: CH }, { group_id: GROUP, user_id: '' }] },
  { name: 'removeGroupMemberAction', action: removeGroupMemberAction, table: 'group_members', ok: { group_id: GROUP, user_id: GK }, bad: [{ group_id: 'nope', user_id: GK }, { group_id: GROUP, user_id: '' }] },
  { name: 'setGroupPermissionAction (allow/deny)', action: setGroupPermissionAction, table: 'group_permissions', ok: { group_id: GROUP, permission: KEY, setting: 'deny' }, bad: [{ group_id: 'nope', permission: KEY, setting: 'deny' }, { group_id: GROUP, permission: 'DROP TABLE', setting: 'deny' }, { group_id: GROUP, permission: KEY, setting: 'maybe' }] },
  { name: 'setGroupPermissionAction (not set)', action: setGroupPermissionAction, table: 'group_permissions', ok: { group_id: GROUP, permission: KEY, setting: 'unset' }, bad: [{ group_id: GROUP, permission: '', setting: 'unset' }] },
]

/** A failure: a plain-English { error }, never a success, and the page isn't refreshed as if it saved. */
function expectFailure(result: PermissionSaveResult) {
  expect(result).toEqual({ error: expect.stringMatching(/^[A-Z].+\.$/) })
  expect(JSON.stringify(result)).not.toMatch(/row-level|violates|duplicate key|42501|23505/)
  expect(revalidatePath).not.toHaveBeenCalled()
}

describe.each(CASES)('$name', ({ name, action, table, ok, bad }) => {
  it('saved → success', async () => {
    if (name === 'archiveGroupAction') {
      await expect(action(form(ok))).rejects.toThrow('NEXT_REDIRECT /super-admin/permissions/groups')
    } else {
      expect(await action(form(ok))).toEqual({ success: true })
    }
    expect(writes()).toHaveLength(1)
    expect(revalidatePath).toHaveBeenCalled()
  })

  it('bad id or value → error, nothing written', async () => {
    for (const fields of bad) expectFailure(await action(form(fields)))
    expect(writes()).toEqual([])
  })

  it.each([['Gatekeeper', GK], ['Champion', CH], ['deactivated Super Admin', SA_OFF]])('%s → error, nothing written', async (_l, who) => {
    h.me = who
    expectFailure(await action(form(ok)))
    expect(writes()).toEqual([])
  })

  it('Super Admin without two-step verification → error, nothing written', async () => {
    h.db.aal = 'aal1'
    expectFailure(await action(form(ok)))
    expect(writes()).toEqual([])
  })

  it('signed out → sent to sign in', async () => {
    h.me = null
    await expect(action(form(ok))).rejects.toThrow('NEXT_REDIRECT /login')
    expect(writes()).toEqual([])
  })

  it('database error → error without the database’s own text', async () => {
    h.db.writeErrors[table] = { code: '42501', message: RAW }
    expectFailure(await action(form(ok)))
  })
})

describe('a save that matched no row is not a success', () => {
  it('exception already removed', async () => {
    const result = await revokeIndividualExceptionAction(form({ override_id: MISSING }))
    expectFailure(result)
    expect(result).toEqual({ error: expect.stringContaining('already been removed') })
  })
  it('delegation already ended: its first end time is kept', async () => {
    h.db.tables.role_delegations[0].ended_early_at = '2026-01-01T00:00:00Z'
    const result = await endDelegationAction(form({ delegation_id: DELEGATION }))
    expectFailure(result)
    expect(result).toEqual({ error: expect.stringContaining('already ended') })
    expect(h.db.tables.role_delegations[0].ended_early_at).toBe('2026-01-01T00:00:00Z')
  })
  it('group already archived: no redirect', async () => {
    h.db.tables.permission_groups[0].is_active = false
    const result = await archiveGroupAction(form({ group_id: GROUP }))
    expectFailure(result)
    expect(result).toEqual({ error: expect.stringContaining('already been archived') })
  })
  it('person no longer in the group', async () => {
    const result = await removeGroupMemberAction(form({ group_id: GROUP, user_id: CH }))
    expectFailure(result)
    expect(result).toEqual({ error: expect.stringContaining('no longer in the group') })
  })
})

describe('addGroupMemberAction', () => {
  it('already a member → says so', async () => {
    h.db.writeErrors.group_members = { code: '23505', message: 'duplicate key value violates unique constraint' }
    const result = await addGroupMemberAction(form({ group_id: GROUP, user_id: GK }))
    expectFailure(result)
    expect(result).toEqual({ error: expect.stringContaining('already in the group') })
  })
})

describe('setGroupPermissionAction', () => {
  const set = (setting: string, permission = KEY) => setGroupPermissionAction(form({ group_id: GROUP, permission, setting }))

  it('already at that setting → success, nothing written', async () => {
    expect(await set('allow')).toEqual({ success: true })
    expect(await set('unset', 'publish_club_announcements')).toEqual({ success: true })
    expect(writes()).toEqual([])
  })
  it('current setting can’t be read → error, nothing written', async () => {
    h.db.readErrors = { group_permissions: { message: 'connection lost' } }
    expectFailure(await set('deny'))
    expectFailure(await set('unset'))
    expect(writes()).toEqual([])
  })
})
