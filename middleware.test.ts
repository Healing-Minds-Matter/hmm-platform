import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// Security Finding 2: the web app checks account status on every request,
// not only at login.

type Status = { role: string; is_active: boolean; deactivation_reason: string | null; must_change_password: boolean }
const s = vi.hoisted(() => ({
  signedIn: true,
  status: null as Status | null,
  rpcError: false,
  fallbackProfile: null as Status | null,
  fallbackError: false,
  signOuts: 0,
  aal: 'aal2' as 'aal1' | 'aal2',
}))

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: s.signedIn ? { id: 'u1' } : null } }),
      getSession: async () => ({ data: { session: null } }),
      signOut: async () => { s.signOuts++ },
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: s.aal, nextLevel: 'aal2' }, error: null }) },
    },
    rpc: async (name: string) => {
      expect(name).toBe('my_account_status')
      return s.rpcError ? { data: null, error: { message: 'boom' } } : { data: s.status ? [s.status] : [], error: null }
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => (s.fallbackError ? { data: null, error: { code: '08006', message: 'down' } } : { data: s.fallbackProfile, error: null }) }) }) }),
  }),
}))

import { middleware } from '@/middleware'

const active = (role: string): Status => ({ role, is_active: true, deactivation_reason: null, must_change_password: false })
const inactive = (role: string, reason: string): Status => ({ role, is_active: false, deactivation_reason: reason, must_change_password: false })

function req(path: string, init?: { method?: string; headers?: Record<string, string> }) {
  return new NextRequest(new URL(path, 'http://localhost:3000'), init)
}
const location = (res: Response) => res.headers.get('location')?.replace('http://localhost:3000', '') ?? null

beforeEach(() => { s.signedIn = true; s.status = null; s.rpcError = false; s.fallbackProfile = null; s.fallbackError = false; s.signOuts = 0; s.aal = 'aal2' })

describe('middleware: account status on every request', () => {
  it('active Champion → page served', async () => {
    s.status = active('champion')
    const res = await middleware(req('/champion/gatekeepers'))
    expect(location(res)).toBeNull()
    expect(s.signOuts).toBe(0)
  })

  it('deactivated Champion mid-session → signed out, sent to their login with a reason', async () => {
    s.status = inactive('champion', 'manual')
    const res = await middleware(req('/champion/gatekeepers'))
    expect(location(res)).toBe('/champion/login?error=account_inactive')
    expect(s.signOuts).toBe(1)
  })

  it('club deactivated → "club inactive" message', async () => {
    s.status = inactive('champion', 'club_deactivated')
    expect(location(await middleware(req('/champion')))).toBe('/champion/login?error=club_inactive')
  })

  it('deactivated Super Admin → signed out', async () => {
    s.status = inactive('super_admin', 'manual')
    expect(location(await middleware(req('/super-admin/clubs')))).toBe('/login?error=account_inactive')
    expect(s.signOuts).toBe(1)
  })

  it('signed in with no profile → signed out', async () => {
    s.status = null
    expect(location(await middleware(req('/super-admin')))).toBe('/login?error=account_inactive')
    expect(s.signOuts).toBe(1)
  })

  it('HMM-566: a background prefetch gets the redirect but does not sign out', async () => {
    s.status = inactive('champion', 'club_deactivated')
    const res = await middleware(req('/champion/events', { headers: { 'next-router-prefetch': '1' } }))
    expect(location(res)).toBe('/champion/login?error=club_inactive')
    expect(s.signOuts).toBe(0)
    // The real click that follows still has the session, so it is the one
    // that signs out, and it carries the reason.
    const click = await middleware(req('/champion/events'))
    expect(location(click)).toBe('/champion/login?error=club_inactive')
    expect(s.signOuts).toBe(1)
  })

  it('HMM-566: …the same for a deactivated account (purpose: prefetch)', async () => {
    s.status = inactive('champion', 'manual')
    const res = await middleware(req('/champion', { headers: { purpose: 'prefetch' } }))
    expect(location(res)).toBe('/champion/login?error=account_inactive')
    expect(s.signOuts).toBe(0)
  })

  it('deactivated user calling a server action → signed out, no redirect (the action then finds no user)', async () => {
    s.status = inactive('champion', 'manual')
    const res = await middleware(req('/champion/gatekeepers', { method: 'POST', headers: { 'next-action': 'abc' } }))
    expect(location(res)).toBeNull()
    expect(s.signOuts).toBe(1)
  })

  it('deactivated user with an old cookie on the login page → signed out, stays on login (no loop)', async () => {
    s.status = inactive('champion', 'manual')
    const res = await middleware(req('/champion/login'))
    expect(location(res)).toBeNull()
    expect(s.signOuts).toBe(1)
  })

  it('reactivated user → allowed again', async () => {
    s.status = active('champion')
    expect(location(await middleware(req('/champion')))).toBeNull()
  })

  it('status check fails (database error) → not signed out; role gating still uses the profile', async () => {
    s.rpcError = true
    s.fallbackProfile = active('champion')
    expect(location(await middleware(req('/champion')))).toBeNull()
    expect(location(await middleware(req('/super-admin')))).toBe('/champion')
    expect(s.signOuts).toBe(0)
  })

  it('reset-password page (public, reads no data) is not interrupted', async () => {
    s.status = inactive('gatekeeper', 'manual')
    expect(location(await middleware(req('/reset-password')))).toBeNull()
    expect(s.signOuts).toBe(0)
  })
})

describe('middleware: Super Admins need two-step verification (Review Finding 8)', () => {
  it('Super Admin with a password-only session → sent to the verification page', async () => {
    s.status = active('super_admin'); s.aal = 'aal1'
    expect(location(await middleware(req('/super-admin/clubs')))).toBe('/mfa')
  })
  it('…from a sign-in page too', async () => {
    s.status = active('super_admin'); s.aal = 'aal1'
    expect(location(await middleware(req('/login')))).toBe('/mfa')
  })
  it('…but not signed out (they only need the code)', async () => {
    s.status = active('super_admin'); s.aal = 'aal1'
    await middleware(req('/super-admin'))
    expect(s.signOuts).toBe(0)
  })
  it('…and a server action is not served a redirect (its guard refuses it)', async () => {
    s.status = active('super_admin'); s.aal = 'aal1'
    const res = await middleware(req('/super-admin/clubs', { method: 'POST', headers: { 'next-action': 'abc' } }))
    expect(location(res)).toBeNull()
  })
  it('Super Admin, password-only, on the verification page → served', async () => {
    s.status = active('super_admin'); s.aal = 'aal1'
    expect(location(await middleware(req('/mfa')))).toBeNull()
  })
  it('Super Admin, verified → Super Admin pages served; the verification page sends them on', async () => {
    s.status = active('super_admin'); s.aal = 'aal2'
    expect(location(await middleware(req('/super-admin/clubs')))).toBeNull()
    expect(location(await middleware(req('/mfa')))).toBe('/super-admin')
  })
  it('Champion → no verification needed; the page sends them to their dashboard', async () => {
    s.status = active('champion'); s.aal = 'aal1'
    expect(location(await middleware(req('/champion/gatekeepers')))).toBeNull()
    expect(location(await middleware(req('/mfa')))).toBe('/champion')
  })
  it('signed out → the verification page needs a sign-in', async () => {
    s.signedIn = false
    expect(location(await middleware(req('/mfa')))).toBe('/login')
  })
})

describe('middleware: signed-out server actions (HMM-501)', () => {
  const action = { method: 'POST', headers: { 'next-action': 'abc' } }
  beforeEach(() => { s.signedIn = false })

  it.each([
    ['/super-admin/permissions', '/login'],
    ['/champion/gatekeepers', '/champion/login'],
  ])('%s → not run; the browser is told to open %s', async (path, login) => {
    const res = await middleware(req(path, action))
    expect(res.status).toBe(200)
    expect(res.headers.get('x-action-redirect')).toBe(`${login};push`)
    expect(location(res)).toBeNull()
    // The request stops here: this header would pass it on to the action.
    expect(res.headers.get('x-middleware-next')).toBeNull()
    expect(res.headers.get('content-security-policy')).toBeTruthy()
  })

  it.each([
    ['opening a page', { method: 'GET' }],
    ['a page request that only carries the action header', { method: 'GET', headers: { 'next-action': 'abc' } }],
    ['a POST that is not a server action', { method: 'POST' }],
  ])('%s → ordinary redirect to login', async (_label, init) => {
    const res = await middleware(req('/super-admin/permissions', init))
    expect(location(res)).toBe('/login')
    expect(res.headers.get('x-action-redirect')).toBeNull()
  })

  it('signing in (an action on a public page) → still runs', async () => {
    const res = await middleware(req('/login', action))
    expect(res.headers.get('x-middleware-next')).toBe('1')
    expect(res.headers.get('x-action-redirect')).toBeNull()
  })
})

describe('/which-portal (HMM-539)', () => {
  it('signed out → page served', async () => {
    s.signedIn = false
    expect(location(await middleware(req('/which-portal?error=link_expired')))).toBeNull()
  })
  it.each([['champion', '/champion'], ['super_admin', '/super-admin']])('signed-in %s → own dashboard', async (role, home) => {
    s.status = active(role)
    expect(location(await middleware(req('/which-portal')))).toBe(home)
  })
})

// HMM-637: a fault while reading the profile is not a deactivated account.
describe('middleware: profile lookup fails (HMM-637)', () => {
  it('status check and profile query both fail → not signed out, "Something went wrong" page with Try again', async () => {
    s.rpcError = true
    s.fallbackError = true
    const res = await middleware(req('/champion/events?tab=past'))
    expect(location(res)).toBeNull()
    expect(res.status).toBe(503)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const html = await res.text()
    expect(html).toContain('Something went wrong. Please try again.')
    expect(html).toContain('<a href="/champion/events?tab=past">Try again</a>')
    expect(s.signOuts).toBe(0)
  })

  it('…the same on a Super Admin page — no redirect loop', async () => {
    s.rpcError = true
    s.fallbackError = true
    const res = await middleware(req('/super-admin'))
    expect(location(res)).toBeNull()
    expect(res.status).toBe(503)
    expect(s.signOuts).toBe(0)
  })

  it('status check fails and no profile comes back → the same page, not a loop between portals', async () => {
    s.rpcError = true
    s.fallbackProfile = null
    for (const path of ['/champion', '/super-admin']) {
      const res = await middleware(req(path))
      expect(location(res)).toBeNull()
      expect(res.status).toBe(503)
    }
    expect(s.signOuts).toBe(0)
  })

  it('a server action passes through (its own guard decides), not signed out', async () => {
    s.rpcError = true
    s.fallbackError = true
    const res = await middleware(req('/champion/gatekeepers', { method: 'POST', headers: { 'next-action': 'abc' } }))
    expect(location(res)).toBeNull()
    expect(res.status).toBe(200)
    expect(s.signOuts).toBe(0)
  })

  it('a sign-in page is still shown, not signed out', async () => {
    s.rpcError = true
    s.fallbackError = true
    const res = await middleware(req('/champion/login'))
    expect(location(res)).toBeNull()
    expect(res.status).toBe(200)
    expect(s.signOuts).toBe(0)
  })

  it('the Try again address is escaped', async () => {
    s.rpcError = true
    s.fallbackError = true
    const html = await (await middleware(req('/champion?q=%22%3E%3Cscript%3E'))).text()
    expect(html).not.toContain('"><script>')
  })

  it('a really inactive account keeps today\'s behaviour (signed out, sent to login)', async () => {
    s.status = inactive('champion', 'manual')
    expect(location(await middleware(req('/champion')))).toBe('/champion/login?error=account_inactive')
    expect(s.signOuts).toBe(1)
  })
})
