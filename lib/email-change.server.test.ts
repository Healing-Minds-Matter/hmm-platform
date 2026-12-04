import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeDb, fakeClient, type FakeDb } from '@/lib/testing/fake-supabase'

// Security Finding 3: someone else's sign-in email only changes once the new
// address confirms a one-time, expiring link.

const h = vi.hoisted(() => ({
  db: null as unknown as FakeDb,
  mails: [] as { kind: string; to: string; url?: string }[],
  signedIn: false,
  calls: [] as string[],
  allowed: true,
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeClient(h.db, 'admin') }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/lib/send-email', () => ({
  sendEmailChangeConfirmation: vi.fn(async (p: { to: string; confirmUrl: string }) => { h.mails.push({ kind: 'confirm', to: p.to, url: p.confirmUrl }); return {} }),
  sendEmailChangeNotice: vi.fn(async (p: { to: string }) => { h.mails.push({ kind: 'notice', to: p.to }); return {} }),
}))

// Review Finding 2: what happens to sessions and set-password links on confirmation.
vi.mock('@/lib/account-setup.server', () => ({
  revokeUserSessions: vi.fn(async (id: string) => { h.calls.push(`revoke:${id}`); return true }),
  cancelAccountSetupInvites: vi.fn(async (id: string) => { h.calls.push(`cancel:${id}`) }),
  hasSignedIn: vi.fn(async () => h.signedIn),
  issueAccountSetupInvite: vi.fn(async (p: { userId: string; requestedBy: string }) => { h.calls.push(`invite:${p.userId}:${p.requestedBy}`); return { ok: true } }),
}))

import { confirmAccountEmailChange, hashEmailChangeToken, requestAccountEmailChange } from '@/lib/email-change.server'

const request = () => requestAccountEmailChange({
  userId: 'gk', currentEmail: 'old@example.com', newEmail: 'New@Example.com', fullName: 'Asha', requestedBy: 'champ', siteUrl: 'https://hmm.test',
})
const tokenFromMail = () => new URL(h.mails.filter(m => m.kind === 'confirm').at(-1)!.url!).searchParams.get('token')!
const authWrites = () => h.db.writes.filter(w => w.table === 'auth.users')

beforeEach(() => {
  h.mails = []
  h.signedIn = false
  h.calls = []
  h.allowed = true
  h.db = createFakeDb({
    profiles: [{ id: 'gk', email: 'old@example.com' }, { id: 'other', email: 'taken@example.com' }],
    email_change_requests: [],
    'auth.users': [{ id: 'gk', email: 'old@example.com' }],
  }, {
    can_manage_account_sign_in: () => ({ data: h.allowed, error: null }),
  })
})

describe('requestAccountEmailChange', () => {
  it('release review L2: with no site address on a deployed site, it stops before anything changes', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    vi.stubEnv('NODE_ENV', 'production')
    try {
      await expect(requestAccountEmailChange({
        userId: 'gk', currentEmail: 'old@example.com', newEmail: 'new@example.com', fullName: 'Asha', requestedBy: 'champ',
      })).rejects.toThrow(/NEXT_PUBLIC_SITE_URL is not set/)
    } finally {
      vi.unstubAllEnvs()
    }
    expect(h.db.tables.email_change_requests).toEqual([])
    expect(h.mails).toEqual([])
  })

  it('stores only a hash, emails the link to the NEW address and a notice to the current one, changes nothing yet', async () => {
    expect(await request()).toEqual({ ok: true })
    const token = tokenFromMail()
    const [req] = h.db.tables.email_change_requests
    expect(req.new_email).toBe('new@example.com')
    expect(req.token_hash).toBe(hashEmailChangeToken(token))
    expect(JSON.stringify(req)).not.toContain(token)
    expect(h.mails.map(m => [m.kind, m.to])).toEqual([['confirm', 'new@example.com'], ['notice', 'old@example.com']])
    expect(authWrites()).toEqual([])
    expect(h.db.tables.profiles[0].email).toBe('old@example.com')
  })

  it('refuses an address that belongs to another account', async () => {
    const r = await requestAccountEmailChange({ userId: 'gk', currentEmail: 'old@example.com', newEmail: 'taken@example.com', fullName: 'A', requestedBy: 'sa' })
    expect(r).toMatchObject({ field: 'email' })
    expect(h.mails).toEqual([])
  })

  it('a newer request replaces the older one', async () => {
    await request(); const first = tokenFromMail()
    await request()
    expect(await confirmAccountEmailChange(first)).toBe('invalid')
  })
})

describe('confirmAccountEmailChange', () => {
  it('valid link → sign-in email and profile change', async () => {
    await request()
    expect(await confirmAccountEmailChange(tokenFromMail())).toBe('done')
    expect(authWrites()[0].values).toMatchObject({ id: 'gk', email: 'new@example.com' })
    expect(h.db.tables.profiles[0].email).toBe('new@example.com')
  })

  it('works only once', async () => {
    await request(); const token = tokenFromMail()
    expect(await confirmAccountEmailChange(token)).toBe('done')
    expect(await confirmAccountEmailChange(token)).toBe('invalid')
    expect(authWrites()).toHaveLength(1)
  })

  it('expired link → nothing changes', async () => {
    await request()
    h.db.tables.email_change_requests[0].expires_at = new Date(Date.now() - 1000).toISOString()
    expect(await confirmAccountEmailChange(tokenFromMail())).toBe('invalid')
    expect(authWrites()).toEqual([])
  })

  it('made-up or empty token → invalid', async () => {
    expect(await confirmAccountEmailChange('nope')).toBe('invalid')
    expect(await confirmAccountEmailChange('')).toBe('invalid')
  })

  it('address taken by someone else in the meantime → not applied', async () => {
    await request()
    h.db.tables.profiles.push({ id: 'late', email: 'new@example.com' })
    expect(await confirmAccountEmailChange(tokenFromMail())).toBe('taken')
    expect(authWrites()).toEqual([])
  })
})

describe('confirmAccountEmailChange — Review Finding 2', () => {
  it('ends every session of the account and cancels set-password links sent to the old address', async () => {
    h.signedIn = true
    await request()
    expect(await confirmAccountEmailChange(tokenFromMail())).toBe('done')
    expect(h.calls).toEqual(['revoke:gk', 'cancel:gk'])
  })

  it('typo fixed before first sign-in → a fresh set-password link goes to the corrected address', async () => {
    await request()
    expect(await confirmAccountEmailChange(tokenFromMail())).toBe('done')
    expect(h.calls).toContain('invite:gk:champ')
  })

  it('account already signed in → no set-password link', async () => {
    h.signedIn = true
    await request()
    await confirmAccountEmailChange(tokenFromMail())
    expect(h.calls.some(c => c.startsWith('invite:'))).toBe(false)
  })

  it('refused by the database at confirmation (Champion request, Gatekeeper signed in since) → not applied', async () => {
    await request()
    h.db.writeErrors.email_change_requests = { code: '42501', message: 'refused' }
    expect(await confirmAccountEmailChange(tokenFromMail())).toBe('not_allowed')
    expect(authWrites()).toEqual([])
    expect(h.db.tables.profiles[0].email).toBe('old@example.com')
    expect(h.calls).toEqual([])
  })
})

// Release Readiness M2: the link is only used up once every check has passed,
// and the sign-in email and profile email never end up different.
describe('confirmAccountEmailChange — a failure does not use up the link', () => {
  const linkUsed = () => h.db.tables.email_change_requests[0].confirmed_at ?? null

  it('address taken → link still unused, and works once the address is free again', async () => {
    await request(); const token = tokenFromMail()
    h.db.tables.profiles.push({ id: 'late', email: 'new@example.com' })
    expect(await confirmAccountEmailChange(token)).toBe('taken')
    expect(linkUsed()).toBeNull()
    h.db.tables.profiles.pop()
    expect(await confirmAccountEmailChange(token)).toBe('done')
  })

  it('requester no longer allowed → refused before anything is written', async () => {
    await request()
    h.allowed = false
    expect(await confirmAccountEmailChange(tokenFromMail())).toBe('not_allowed')
    expect(linkUsed()).toBeNull()
    expect(authWrites()).toEqual([])
    expect(h.db.writes.some(w => w.table === 'email_change_requests' && w.op === 'update' && 'confirmed_at' in w.values)).toBe(false)
  })

  it('sign-in email update fails → link handed back, profile unchanged, retry works', async () => {
    await request(); const token = tokenFromMail()
    h.db.writeErrors['auth.users'] = { message: 'boom', code: 'unexpected_failure' }
    expect(await confirmAccountEmailChange(token)).toBe('error')
    expect(linkUsed()).toBeNull()
    expect(h.db.tables.profiles[0].email).toBe('old@example.com')
    delete h.db.writeErrors['auth.users']
    expect(await confirmAccountEmailChange(token)).toBe('done')
    expect(h.db.tables.profiles[0].email).toBe('new@example.com')
  })

  it('profile update fails → sign-in email put back to the old one, link handed back, retry works', async () => {
    await request(); const token = tokenFromMail()
    h.db.writeErrors.profiles = { message: 'boom', code: 'XX000' }
    expect(await confirmAccountEmailChange(token)).toBe('error')
    expect(authWrites().map(w => w.values.email)).toEqual(['new@example.com', 'old@example.com'])
    expect(h.db.tables.profiles[0].email).toBe('old@example.com')
    expect(linkUsed()).toBeNull()
    expect(h.calls).toEqual([])
    delete h.db.writeErrors.profiles
    expect(await confirmAccountEmailChange(token)).toBe('done')
    expect(authWrites().at(-1)!.values.email).toBe('new@example.com')
    expect(h.db.tables.profiles[0].email).toBe('new@example.com')
  })

  it('a used link stays used after success', async () => {
    await request(); const token = tokenFromMail()
    expect(await confirmAccountEmailChange(token)).toBe('done')
    expect(linkUsed()).not.toBeNull()
    expect(await confirmAccountEmailChange(token)).toBe('invalid')
  })
})
