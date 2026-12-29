import { beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-567 (HMM-126 AC-e): a Super Admin can resend a set-password link to a
// Champion who has never signed in. Nobody else can, and not once they have.

const SA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const CH = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const CH_OFF = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const GK = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const CH2 = 'ffffffff-ffff-4fff-8fff-ffffffffffff'

type Profile = { id: string; role: string; club_id: string | null; is_active: boolean }

const db = vi.hoisted(() => ({
  userId: null as string | null,
  profiles: [] as Profile[],
  signedIn: new Set<string>(),
}))

function table(name: string) {
  const rows = () => (name === 'profiles' ? db.profiles : []) as Record<string, unknown>[]
  const filters: [string, unknown][] = []
  const match = () => rows().filter(r => filters.every(([c, v]) => r[c] === v))
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => { filters.push([column, value]); return builder },
    maybeSingle: async () => ({ data: match()[0] ?? null, error: null }),
    single: async () => ({ data: match()[0] ?? null, error: match()[0] ? null : { message: 'not found' } }),
  }
  return builder
}

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: db.userId ? { id: db.userId } : null } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null }) },
    },
    from: (name: string) => table(name),
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: (name: string) => table(name), auth: { admin: {} } }) }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/create-invited-user', () => ({ createAuthAccount: vi.fn() }))
vi.mock('@/lib/account-setup.server', () => ({
  issueAccountSetupInvite: vi.fn(async () => ({ ok: true })),
  hasSignedIn: vi.fn(async (id: string) => db.signedIn.has(id)),
}))
vi.mock('@/lib/delegations.server', () => ({ endDelegationsForDeactivatedUser: vi.fn(), endDelegationsForMovedUser: vi.fn() }))
vi.mock('@/lib/phone-uniqueness.server', () => ({ checkPhoneAvailable: vi.fn(), describePhoneDbError: vi.fn(), phoneChanged: vi.fn() }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('NEXT_REDIRECT') }) }))

import { resendChampionInviteAction } from '@/actions/champions'
import { issueAccountSetupInvite } from '@/lib/account-setup.server'

const run = (id: string) => {
  const f = new FormData()
  f.set('champion_id', id)
  return resendChampionInviteAction(null, f)
}

beforeEach(() => {
  vi.mocked(issueAccountSetupInvite).mockClear()
  db.userId = SA
  db.signedIn = new Set()
  db.profiles = [
    { id: SA, role: 'super_admin', club_id: null, is_active: true },
    { id: CH, role: 'champion', club_id: 'club', is_active: true },
    { id: CH2, role: 'champion', club_id: 'club', is_active: true },
    { id: CH_OFF, role: 'champion', club_id: 'club', is_active: false },
    { id: GK, role: 'gatekeeper', club_id: 'club', is_active: true },
  ]
})

describe('resendChampionInviteAction', () => {
  it('Super Admin, Champion never signed in: sends a new link, requested by the Super Admin', async () => {
    expect(await run(CH)).toEqual({ success: true })
    expect(issueAccountSetupInvite).toHaveBeenCalledWith({ userId: CH, requestedBy: SA })
  })

  it('refused once the Champion has signed in', async () => {
    db.signedIn.add(CH)
    const r = await run(CH)
    expect(r?.error).toMatch(/already signed in/)
    expect(issueAccountSetupInvite).not.toHaveBeenCalled()
  })

  it('refused for a deactivated Champion', async () => {
    expect((await run(CH_OFF))?.error).toMatch(/deactivated/)
    expect(issueAccountSetupInvite).not.toHaveBeenCalled()
  })

  it('only for Champions (not a Gatekeeper id, not a bad id)', async () => {
    expect((await run(GK))?.error).toBe('Champion not found.')
    expect((await run('not-a-uuid'))?.error).toBe('Champion not found.')
    expect(issueAccountSetupInvite).not.toHaveBeenCalled()
  })

  it('a Champion caller is refused', async () => {
    db.userId = CH2
    expect((await run(CH))?.error).toMatch(/Only Super Admins/)
    expect(issueAccountSetupInvite).not.toHaveBeenCalled()
  })

  it('a send failure is passed on', async () => {
    vi.mocked(issueAccountSetupInvite).mockResolvedValueOnce({ error: 'The invite email couldn’t be sent. Please try again.' })
    expect((await run(CH))?.error).toMatch(/couldn’t be sent/)
  })
})
