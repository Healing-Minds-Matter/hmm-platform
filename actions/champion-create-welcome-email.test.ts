import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDb, fakeClient, type FakeDb } from '@/lib/testing/fake-supabase'

// HMM-636: creating a Champion is all or nothing. If the welcome email can't
// be sent (or the site address isn't set), no account is left behind, so a
// retry with the same email works.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const CLUB_A = id(901)
const SA = id(1)
const NEW_USER = id(50)

const h = vi.hoisted(() => ({
  db: null as unknown as FakeDb,
  me: null as string | null,
  invite: (async () => ({ ok: true })) as (p: unknown) => Promise<{ ok: true } | { error: string }>,
  invites: [] as unknown[],
  deleted: [] as string[],
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient(h.db, 'user', h.me) }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    const c = fakeClient(h.db, 'admin')
    Object.assign(c.auth.admin, { deleteUser: async (uid: string) => { h.deleted.push(uid); return { error: null } } })
    return c
  },
}))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/create-invited-user', () => ({ createAuthAccount: vi.fn(async () => ({ userId: NEW_USER })) }))
vi.mock('@/lib/account-setup.server', () => ({
  hasSignedIn: vi.fn(async () => false),
  issueAccountSetupInvite: vi.fn(async (p: unknown) => { h.invites.push(p); return h.invite(p) }),
}))
vi.mock('@/lib/email-change.server', () => ({ isEmailAvailable: vi.fn(async () => true), requestAccountEmailChange: vi.fn() }))
vi.mock('@/lib/delegations.server', () => ({ endDelegationsForDeactivatedUser: vi.fn(), endDelegationsForMovedUser: vi.fn() }))
vi.mock('@/lib/phone-uniqueness.server', () => ({
  checkPhoneAvailable: vi.fn(async () => null), describePhoneDbError: vi.fn(() => null), phoneChanged: vi.fn(() => false),
}))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('NEXT_REDIRECT') }) }))

import { createChampionAction } from '@/actions/champions'
import { createAuthAccount } from '@/lib/create-invited-user'
import { SITE_URL_NOT_SET, WELCOME_EMAIL_FAILED } from '@/lib/welcome-email.server'

const form = (f: Record<string, string>) => { const d = new FormData(); for (const [k, v] of Object.entries(f)) d.set(k, v); return d }
const valid = () => form({ full_name: 'Maya Lin', email: 'maya@example.com', phone: '', club_id: CLUB_A })
const newProfile = () => h.db.tables.profiles.find(row => row.id === NEW_USER)

beforeEach(() => {
  h.me = SA
  h.invites = []
  h.deleted = []
  h.invite = async () => ({ ok: true })
  vi.mocked(createAuthAccount).mockClear()
  h.db = createFakeDb({
    clubs: [{ id: CLUB_A, name: 'A', is_active: true }],
    profiles: [{ id: SA, role: 'super_admin', club_id: null, is_active: true, email: 'sa@example.com', full_name: 'SA' }],
  })
})
afterEach(() => { vi.unstubAllEnvs() })

describe('createChampionAction: welcome email (HMM-636)', () => {
  it('email sent → account kept, the link uses the site address', async () => {
    expect(await createChampionAction(null, valid())).toEqual({ success: true })
    expect(h.invites).toEqual([{ userId: NEW_USER, requestedBy: SA, siteUrl: 'http://localhost:3000' }])
    expect(newProfile()).toBeTruthy()
    expect(h.deleted).toEqual([])
  })

  it('email can’t be sent → profile and sign-in account removed, clear message', async () => {
    h.invite = async () => ({ error: 'The invite email couldn’t be sent. Please try again.' })
    expect(await createChampionAction(null, valid())).toEqual({ error: WELCOME_EMAIL_FAILED })
    expect(newProfile()).toBeUndefined()
    expect(h.deleted).toEqual([NEW_USER])
  })

  it('the send throws (e.g. network failure) → still removed, same message', async () => {
    h.invite = async () => { throw new Error('fetch failed') }
    expect(await createChampionAction(null, valid())).toEqual({ error: WELCOME_EMAIL_FAILED })
    expect(newProfile()).toBeUndefined()
    expect(h.deleted).toEqual([NEW_USER])
  })

  it('site address not set on a deployed site → refused before anything is created', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    expect(await createChampionAction(null, valid())).toEqual({ error: SITE_URL_NOT_SET })
    expect(createAuthAccount).not.toHaveBeenCalled()
    expect(h.invites).toEqual([])
    expect(newProfile()).toBeUndefined()
  })
})
