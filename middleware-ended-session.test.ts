import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// HMM-566: deactivation deletes the person's sessions at once, so their next
// click arrives signed out. The middleware asks endedSessionReason() why, and
// shows that reason on the login page.

const s = vi.hoisted(() => ({ reason: null as 'club_inactive' | 'account_inactive' | null, calls: [] as { name: string }[][] }))

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: null } }),
      getSession: async () => ({ data: { session: null } }),
      signOut: async () => {},
    },
  }),
}))

vi.mock('@/lib/auth/ended-session', () => ({
  endedSessionReason: async (_supabase: unknown, cookies: { name: string }[]) => { s.calls.push(cookies); return s.reason },
}))

import { middleware } from '@/middleware'

const location = (res: Response) => res.headers.get('location')?.replace('http://localhost:3000', '') ?? null
function req(path: string, cookie?: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  return new NextRequest(new URL(path, 'http://localhost:3000'), {
    ...init, headers: { ...(init.headers ?? {}), ...(cookie ? { cookie } : {}) },
  })
}

beforeEach(() => { s.reason = null; s.calls = [] })

describe('middleware: why a signed-in browser lost its session', () => {
  it('club paused → Champion login with "club inactive"', async () => {
    s.reason = 'club_inactive'
    const res = await middleware(req('/champion/gatekeepers', 'sb-abc-auth-token=base64-x'))
    expect(location(res)).toBe('/champion/login?error=club_inactive')
    expect(s.calls[0].map(c => c.name)).toContain('sb-abc-auth-token')
  })

  it('deactivated by hand → their own login page with "account inactive"', async () => {
    s.reason = 'account_inactive'
    expect(location(await middleware(req('/super-admin/clubs', 'sb-abc-auth-token=base64-x')))).toBe('/login?error=account_inactive')
  })

  it('no reason found → the plain login page, as before', async () => {
    expect(location(await middleware(req('/champion/events', 'sb-abc-auth-token=base64-x')))).toBe('/champion/login')
  })

  it('a server action still gets the action redirect, not a page redirect', async () => {
    s.reason = 'club_inactive'
    const res = await middleware(req('/champion/events', 'sb-abc-auth-token=base64-x', { method: 'POST', headers: { 'next-action': 'abc' } }))
    expect(res.headers.get('x-action-redirect')).toBe('/champion/login;push')
    expect(s.calls).toHaveLength(0)
  })
})
