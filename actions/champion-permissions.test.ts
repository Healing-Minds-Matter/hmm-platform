import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDb, fakeClient, type FakeDb } from '@/lib/testing/fake-supabase'

// HMM-544: the Champion permissions on the Permissions screen block the action
// itself, not just the button. Every action is called with its permission on
// and off. How a permission resolves (exception > group > role default) is the
// database's cert_can, tested in supabase/tests/champion-permissions-rls.mjs;
// here it answers from h.granted.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const CLUB = id(901), SA = id(1), CH = id(2), GK = id(3), GK_OFF = id(4), NEW_USER = id(50), EVENT = id(70)

const h = vi.hoisted(() => ({
  db: null as unknown as FakeDb,
  me: null as string | null,
  granted: new Set<string>(),
  checkFails: false,
  invites: [] as unknown[],
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient(h.db, 'user', h.me) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeClient(h.db, 'admin') }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/create-invited-user', () => ({ createAuthAccount: vi.fn(async () => ({ userId: NEW_USER })) }))
vi.mock('@/lib/account-setup.server', () => ({
  hasSignedIn: vi.fn(async () => false),
  issueAccountSetupInvite: vi.fn(async (p: unknown) => { h.invites.push(p); return { ok: true } }),
}))
vi.mock('@/lib/email-change.server', () => ({ isEmailAvailable: vi.fn(async () => true), requestAccountEmailChange: vi.fn() }))
vi.mock('@/lib/phone-uniqueness.server', () => ({
  checkPhoneAvailable: vi.fn(async () => null), describePhoneDbError: vi.fn(() => null), phoneChanged: vi.fn(() => false),
  findPhoneClash: vi.fn(() => null), loadPhoneOwners: vi.fn(async () => []),
}))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('NEXT_REDIRECT') }) }))

import {
  createGatekeeperAction, createGatekeepersBulkAction, deactivateGatekeeperAction,
  reactivateGatekeeperAction, resendGatekeeperInviteAction, updateGatekeeperAction,
} from '@/actions/gatekeepers'
import { cancelEventAction, createEventAction, updateEventAction } from '@/actions/events'
import { writeAuditLog } from '@/lib/audit'
import { createAuthAccount } from '@/lib/create-invited-user'

const ADD = 'manage_gatekeepers_add', CSV = 'bulk_import_gatekeepers', EDIT = 'edit_gatekeeper_profiles'
const DEACTIVATE = 'deactivate_gatekeepers', SCHEDULE = 'schedule_qpr_sessions'
const ALL = [ADD, CSV, EDIT, DEACTIVATE, SCHEDULE]

const form = (f: Record<string, string>) => { const d = new FormData(); for (const [k, v] of Object.entries(f)) d.set(k, v); return d }
const csv = (intent: 'check' | 'save') => {
  const d = form({ intent })
  d.set('csv_file', new File(['full_name,email,phone,club_id\nAsha,asha@example.com,0771234567,' + CLUB], 'g.csv', { type: 'text/csv' }))
  return d
}
const eventForm = (type: string, over: Record<string, string> = {}) => form({
  title: 'Meeting', type, type_description: 'Parents', event_date: '2027-01-20', start_time: '10:00',
  facilitator: 'Dr. Perera', venue: 'Hall', club_scope: 'selected', club_ids: CLUB, ...over,
})

type Result = { error?: string; success?: boolean; results?: { status: string }[] } | null
type Case = { name: string; needs: string[]; doing: string; entityId?: string; run: () => Promise<Result> }
const CASES: Case[] = [
  { name: 'add', needs: [ADD], doing: 'add Gatekeepers', run: () => createGatekeeperAction(null, form({ full_name: 'Asha', email: 'asha@example.com', phone: '0771234567', club_id: CLUB, send_welcome_email: 'on' })) },
  { name: 'CSV check', needs: [CSV], doing: 'import Gatekeepers', run: () => createGatekeepersBulkAction(null, csv('check')) },
  { name: 'CSV save', needs: [CSV], doing: 'import Gatekeepers', run: () => createGatekeepersBulkAction(null, csv('save')) },
  { name: 'edit', needs: [EDIT], doing: 'edit Gatekeepers', entityId: GK, run: () => updateGatekeeperAction(null, form({ gatekeeper_id: GK, version: '1', full_name: 'New Name', email: `${GK}@example.com`, phone: '0771234567', preferred_language: 'en', club_id: CLUB })) },
  { name: 'deactivate', needs: [DEACTIVATE], doing: 'deactivate Gatekeepers', entityId: GK, run: () => deactivateGatekeeperAction(null, form({ gatekeeper_id: GK })) },
  { name: 'reactivate', needs: [DEACTIVATE], doing: 'reactivate Gatekeepers', entityId: GK_OFF, run: () => reactivateGatekeeperAction(null, form({ gatekeeper_id: GK_OFF, club_id: CLUB })) },
  { name: 'resend invite', needs: [ADD, CSV], doing: 'resend invites', entityId: GK, run: () => resendGatekeeperInviteAction(null, form({ gatekeeper_id: GK })) },
  ...['qpr_session', 'awareness_program', 'workshop', 'other'].map((type): Case => (
    { name: `create event (${type})`, needs: [SCHEDULE], doing: 'schedule events', run: () => createEventAction(null, eventForm(type)) })),
  { name: 'edit event', needs: [SCHEDULE], doing: 'edit events', entityId: EVENT, run: () => updateEventAction(null, eventForm('workshop', { event_id: EVENT })) },
  { name: 'cancel event', needs: [SCHEDULE], doing: 'cancel events', entityId: EVENT, run: () => cancelEventAction(null, form({ event_id: EVENT })) },
]

/** Everything that was changed: permission lookups don't count. */
const changes = () => h.db.writes.filter(w => w.table !== 'rpc:cert_can')
const worked = (r: Result) => r?.success === true || (!r?.error && !!r?.results?.length && r.results.every(x => x.status !== 'failed'))

beforeEach(() => {
  h.me = CH
  h.granted = new Set(ALL)
  h.checkFails = false
  h.invites = []
  vi.mocked(writeAuditLog).mockReset()
  vi.mocked(createAuthAccount).mockClear()
  const p = (pid: string, role: string, extra: Record<string, unknown> = {}) =>
    ({ id: pid, role, club_id: role === 'super_admin' ? null : CLUB, is_active: true, email: `${pid}@example.com`, phone: '+94771234567', version: 1, full_name: 'X', ...extra })
  h.db = createFakeDb({
    clubs: [{ id: CLUB, name: 'A', is_active: true }],
    profiles: [p(SA, 'super_admin'), p(CH, 'champion'), p(GK, 'gatekeeper'), p(GK_OFF, 'gatekeeper', { is_active: false, deactivation_reason: 'manual' })],
    events: [{ id: EVENT, title: 'Meeting', created_by: CH, is_cancelled: false, is_all_clubs: false, event_clubs: [{ club_id: CLUB }] }],
  }, {
    // Like the database: always true for the service role, so a check made with the admin client would be useless.
    cert_can: (args, { client }) => h.checkFails
      ? { data: null, error: { message: 'connection lost' } }
      : { data: client === 'admin' || h.granted.has(args.p_permission as string), error: null },
    save_event: () => ({ data: EVENT, error: null }),
    next_gatekeeper_code: () => ({ data: 'GK-1001', error: null }),
  })
})

describe.each(CASES)('Champion: $name', ({ needs, doing, entityId, run }) => {
  it.each(needs)('works with only %s', async permission => {
    h.granted = new Set([permission])
    expect(worked(await run())).toBe(true)
  })

  it('is refused without it, even with every other permission: nothing changes, and the attempt is recorded', async () => {
    h.granted = new Set(ALL.filter(k => !needs.includes(k)))
    expect(await run()).toEqual({ error: `You don't have permission to ${doing}.` })
    expect(changes()).toEqual([])
    expect(createAuthAccount).not.toHaveBeenCalled()
    expect(h.invites).toEqual([])
    expect(vi.mocked(writeAuditLog).mock.calls).toEqual([[
      expect.objectContaining({ actorId: CH, action: 'access.refused', entityId, details: { attempted: doing, permissions: needs } }),
    ]])
  })

  it('is refused if the permission can’t be checked', async () => {
    h.checkFails = true
    expect((await run())?.error).toMatch(/couldn’t check your permissions/)
    expect(changes()).toEqual([])
  })

  it('is still refused if the attempt can’t be recorded', async () => {
    h.granted = new Set()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(writeAuditLog).mockRejectedValueOnce(new Error('down'))
    expect(await run()).toEqual({ error: `You don't have permission to ${doing}.` })
    expect(changes()).toEqual([])
    log.mockRestore()
  })
})

describe('Super Admin', () => {
  it.each(CASES)('is never blocked by these switches: $name', async ({ run }) => {
    h.me = SA
    h.granted = new Set()
    expect(worked(await run())).toBe(true)
  })
})
