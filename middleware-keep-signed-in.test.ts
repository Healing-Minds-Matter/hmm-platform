import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// HMM-494: the server half of "Keep me signed in".
const s = vi.hoisted(() => ({ role: 'champion', active: true, rpcError: false, token: '', signOuts: 0 }))

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } } }),
      getSession: async () => ({ data: { session: { access_token: s.token } } }),
      signOut: async () => { s.signOuts++ },
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null }) },
    },
    rpc: async () => s.rpcError
      ? { data: null, error: { message: 'boom' } }
      : { data: [{ role: s.role, is_active: s.active, deactivation_reason: s.active ? null : 'manual', must_change_password: false }], error: null },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: s.role, is_active: true, deactivation_reason: null, must_change_password: false } }) }) }) }),
  }),
}))

import { middleware } from '@/middleware'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const T0 = Date.UTC(2026, 11, 16, 4, 0, 0)
const signIn = (id: string) => `x.${Buffer.from(JSON.stringify({ session_id: id, amr: [{ method: 'password', timestamp: T0 / 1000 }] })).toString('base64url')}.y`

/** A visit `after` ms after sign-in; last active at sign-in unless `last` says otherwise. */
async function visit(after: number, { keep, last = 0, path = '/champion', action = false, prefetch = false }: { keep?: string; last?: number | null; path?: string; action?: boolean; prefetch?: boolean } = {}) {
  vi.setSystemTime(T0 + after)
  const cookie = [last === null ? '' : `hmm_last_active=${T0 + last}`, keep === undefined ? '' : `hmm_keep_signed_in=${keep}`].filter(Boolean).join('; ')
  const res = await middleware(new NextRequest(new URL(path, 'http://localhost:3000'), {
    method: action ? 'POST' : 'GET', headers: { cookie, ...(action ? { 'next-action': 'abc' } : {}), ...(prefetch ? { 'next-router-prefetch': '1' } : {}) },
  }))
  return { res, to: res.headers.get('location')?.replace('http://localhost:3000', '') ?? null }
}
const cleared = (res: Awaited<ReturnType<typeof visit>>['res'], name: string) => res.cookies.get(name)?.value === ''
const EXPIRED = '/champion/login?error=session_expired'

beforeEach(() => { vi.useFakeTimers(); Object.assign(s, { role: 'champion', active: true, rpcError: false, token: signIn('mine'), signOuts: 0 }) })
afterEach(() => { vi.useRealTimers() })

describe('not ticked: as before', () => {
  it('29 minutes idle → in; 30 and 31 → signed out', async () => {
    expect((await visit(29 * MIN)).to).toBeNull()
    expect((await visit(30 * MIN)).to).toBe(EXPIRED)
    expect((await visit(31 * MIN)).to).toBe(EXPIRED)
  })
  it('HMM-566: a background prefetch after 30 minutes gets the redirect but leaves the session for the real click', async () => {
    const pre = await visit(31 * MIN, { prefetch: true })
    expect(pre.to).toBe(EXPIRED)
    expect(s.signOuts).toBe(0)
    expect((await visit(31 * MIN)).to).toBe(EXPIRED)
    expect(s.signOuts).toBe(1)
  })
  it('12 hours, still active → signed out', async () => {
    expect((await visit(12 * HOUR - 1, { last: 12 * HOUR - MIN })).to).toBeNull()
    expect((await visit(12 * HOUR, { last: 12 * HOUR - MIN })).to).toBe(EXPIRED)
  })
})

describe('ticked', () => {
  it.each([29 * MIN, 30 * MIN, 31 * MIN, 12 * HOUR, 7 * DAY - 1])('idle for %i ms → still in', async after => {
    expect((await visit(after, { keep: 'mine' })).to).toBeNull()
    expect(s.signOuts).toBe(0)
  })
  it('still in after the last-active cookie has expired (over 12 hours away)', async () => {
    expect((await visit(3 * DAY, { keep: 'mine', last: null })).to).toBeNull()
  })
  it('7 days after signing in → signed out even while active, and both cookies cleared', async () => {
    const { res, to } = await visit(7 * DAY, { keep: 'mine', last: 7 * DAY - MIN })
    expect(to).toBe(EXPIRED)
    expect(s.signOuts).toBe(1)
    expect(cleared(res, 'hmm_keep_signed_in')).toBe(true)
    expect(cleared(res, 'hmm_last_active')).toBe(true)
  })
  it('a visit never renews the 7 days', async () => {
    const { res } = await visit(2 * DAY, { keep: 'mine' })
    expect(res.cookies.get('hmm_keep_signed_in')).toBeUndefined()
  })
  it('deactivated while away → signed out with the reason, cookie cleared', async () => {
    s.active = false
    const { res, to } = await visit(DAY, { keep: 'mine' })
    expect(to).toBe('/champion/login?error=account_inactive')
    expect(cleared(res, 'hmm_keep_signed_in')).toBe(true)
  })
  it('deactivated mid-visit, calling a server action → signed out, cookie cleared', async () => {
    s.active = false
    const { res, to } = await visit(5 * MIN, { keep: 'mine', action: true })
    expect(to).toBeNull()
    expect(s.signOuts).toBe(1)
    expect(cleared(res, 'hmm_keep_signed_in')).toBe(true)
  })
})

describe('the normal limits apply when', () => {
  it.each(['', 'true', 'garbage', 'an-older-sign-in'])('the cookie is %j', async keep => {
    expect((await visit(31 * MIN, { keep })).to).toBe(EXPIRED)
  })
  it('someone else signs in on the same browser', async () => {
    s.token = signIn('someone-else')
    expect((await visit(31 * MIN, { keep: 'mine' })).to).toBe(EXPIRED)
  })
  it('a Super Admin has the cookie, even a matching one', async () => {
    s.role = 'super_admin'
    expect((await visit(29 * MIN, { keep: 'mine', path: '/super-admin' })).to).toBeNull()
    expect((await visit(31 * MIN, { keep: 'mine', path: '/super-admin' })).to).toBe('/login?error=session_expired')
    expect((await visit(12 * HOUR, { keep: 'mine', last: 12 * HOUR - MIN, path: '/super-admin' })).to).toBe('/login?error=session_expired')
  })
  it('the role cannot be read', async () => {
    s.rpcError = true
    expect((await visit(31 * MIN, { keep: 'mine' })).to).toBe(EXPIRED)
  })
})
