// HMM-354: a reset link carrying a one-time token (token_hash + type=recovery)
// is verified with Supabase's /verify endpoint, works in any browser, and
// leads to the new-password form. Other token types are ignored.
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-secret'
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.test'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
  return { jar: new Map<string, string>(), verifyBodies: [] as unknown[], used: false }
})
const store = {
  get: (name: string) => (h.jar.has(name) ? { name, value: h.jar.get(name)! } : undefined),
  getAll: () => [...h.jar].map(([name, value]) => ({ name, value })),
  set: (name: string, value: string) => { h.jar.set(name, value) },
}
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => store }))

import { GET } from '@/app/auth/callback/route'
import { RESET_GRANT_COOKIE } from '@/lib/password-reset-grant.server'

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url')
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01' } })
const user = { id: 'user-1', email: 'zz@example.com', aud: 'authenticated' }

async function fakeSupabase(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const { pathname } = new URL(input instanceof Request ? input.url : input)
  if (pathname === '/auth/v1/verify') {
    h.verifyBodies.push(JSON.parse(String(init?.body ?? '{}')))
    if (h.used) return reply({ code: 'otp_expired', message: 'Token has expired or is invalid' }, 403)
    h.used = true
    const exp = Math.floor(Date.now() / 1000) + 7200
    return reply({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, session_id: 's1', exp })}.c2ln`, refresh_token: 'r', token_type: 'bearer', expires_in: 7200, expires_at: exp, user })
  }
  if (pathname === '/auth/v1/user') return reply(user)
  if (pathname === '/rest/v1/profiles') return reply({ role: 'champion' })
  throw new Error(`unexpected request: ${pathname}`)
}
async function open(qs: string) {
  const res = await GET(new NextRequest(`http://localhost:3000/auth/callback?${qs}`))
  return res.headers.get('location')!.replace('http://localhost:3000', '')
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(fakeSupabase))
  Object.assign(h, { verifyBodies: [], used: false })
  h.jar.clear()
})
afterEach(() => vi.unstubAllGlobals())

describe('HMM-354: one-time reset token', () => {
  it('works in a browser that never asked for the link, and opens the form', async () => {
    expect(await open('next=/reset-password&token_hash=th1&type=recovery')).toBe('/reset-password')
    expect(h.verifyBodies).toEqual([expect.objectContaining({ token_hash: 'th1', type: 'recovery' })])
    expect(h.jar.has(RESET_GRANT_COOKIE)).toBe(true)
  })

  it('a used or expired token asks for a new link', async () => {
    await open('next=/reset-password&token_hash=th1&type=recovery')
    h.jar.clear()
    const to = await open('next=/reset-password&token_hash=th1&type=recovery')
    expect(to).toMatch(/forgot-password\?error=link_expired|which-portal/)
    expect(h.jar.has(RESET_GRANT_COOKIE)).toBe(false)
  })

  it('ignores token types other than recovery', async () => {
    const to = await open('next=/reset-password&token_hash=th1&type=email_change')
    expect(h.verifyBodies).toEqual([])
    expect(to).not.toBe('/reset-password')
  })
})
