import { beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-494: setting and clearing the "Keep me signed in" cookie.
const s = vi.hoisted(() => ({
  role: 'champion', token: '', signOuts: 0,
  jar: new Map<string, { value: string; options?: Record<string, unknown> }>(),
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: async () => ({ data: { session: { access_token: s.token } }, error: null }),
      getUser: async () => ({ data: { user: { id: 'u1', email: 'a@example.com' } } }),
      getSession: async () => ({ data: { session: { access_token: s.token } } }),
      signOut: async () => { s.signOuts++ },
    },
    rpc: async () => ({ data: [{ role: s.role, is_active: true, deactivation_reason: null, must_change_password: false }], error: null }),
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { role: s.role } }) }) }) }),
  }),
}))
vi.mock('@/lib/email-sync.server', () => ({ syncProfileEmail: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc: async () => ({ data: null, error: null }) }) }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => s.jar.get(n),
    set: (n: string, value: string, options?: Record<string, unknown>) => { s.jar.set(n, { value, options }) },
    delete: (n: string) => { s.jar.delete(n) },
  }),
  headers: async () => ({ get: () => null }),
}))
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`) } }))

import { loginAction, logoutAction, sessionTimeoutLogoutAction, signOutToForgotPasswordAction } from '@/actions/auth'

const KEEP = 'hmm_keep_signed_in'
const DAY = 24 * 60 * 60 * 1000
const newSignIn = (id: string, ago = 0) => {
  s.token = `x.${Buffer.from(JSON.stringify({ session_id: id, amr: [{ timestamp: Math.floor((Date.now() - ago) / 1000) }] })).toString('base64url')}.y`
}
function login(tick?: string) {
  const f = new FormData()
  f.set('email', 'a@example.com'); f.set('password', 'pw'); f.set('portal', s.role)
  if (tick !== undefined) f.set('keep_signed_in', tick)
  return expect(loginAction(null, f)).rejects.toThrow('redirect:')
}

beforeEach(() => { s.role = 'champion'; s.signOuts = 0; s.jar.clear(); newSignIn('first') })

describe('signing in', () => {
  it('Champion, ticked → a protected cookie holding this sign-in, for 7 days', async () => {
    await login('on')
    expect(s.jar.get(KEEP)).toEqual({
      value: 'first', options: expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 60 * 60 }),
    })
  })
  it.each([undefined, '', 'off', 'true', '1'])('Champion, box sends %j → no cookie', async tick => {
    await login(tick)
    expect(s.jar.has(KEEP)).toBe(false)
  })
  it('Super Admin, ticked → no cookie', async () => {
    s.role = 'super_admin'
    await login('on')
    expect(s.jar.has(KEEP)).toBe(false)
  })
  it('a later sign-in without the tick removes an old cookie', async () => {
    await login('on')
    newSignIn('second')
    await login()
    expect(s.jar.has(KEEP)).toBe(false)
  })
  it('the cookie is marked secure on the live site', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.resetModules()
    const fresh = await import('@/actions/auth')
    const f = new FormData()
    f.set('email', 'a@example.com'); f.set('password', 'pw'); f.set('portal', 'champion'); f.set('keep_signed_in', 'on')
    await expect(fresh.loginAction(null, f)).rejects.toThrow('redirect:/champion')
    expect(s.jar.get(KEEP)?.options?.secure).toBe(true)
    vi.unstubAllEnvs()
  })
})

describe('signing out clears it', () => {
  it('log out', async () => {
    await login('on')
    await expect(logoutAction()).rejects.toThrow('redirect:/champion/login')
    expect(s.jar.has(KEEP)).toBe(false)
  })
  it('"Forgot current password?"', async () => {
    await login('on')
    await expect(signOutToForgotPasswordAction()).rejects.toThrow('redirect:')
    expect(s.jar.has(KEEP)).toBe(false)
    expect(s.jar.has('hmm_last_active')).toBe(false)
  })
})

describe('the browser timer asks to sign out', () => {
  it('not ticked → signed out', async () => {
    await login()
    await expect(sessionTimeoutLogoutAction()).rejects.toThrow('session_expired')
    expect(s.signOuts).toBe(1)
  })
  it('an old tab’s timer does not end a ticked sign-in', async () => {
    await login('on')
    expect(await sessionTimeoutLogoutAction()).toEqual({ stillSignedIn: true })
    expect(s.signOuts).toBe(0)
  })
  it('ticked, after 7 days → signed out and cleared', async () => {
    await login('on')
    newSignIn('first', 7 * DAY)
    await expect(sessionTimeoutLogoutAction()).rejects.toThrow('session_expired')
    expect(s.jar.has(KEEP)).toBe(false)
  })
})
