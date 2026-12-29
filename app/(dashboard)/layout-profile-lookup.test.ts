// @vitest-environment jsdom
import { createElement as h, type ReactElement } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-637: the dashboard layout treats a fault while reading the profile as
// "something went wrong", not as a deactivated account.

const s = vi.hoisted(() => ({
  profile: null as Record<string, unknown> | null,
  profileError: null as { code: string } | null,
  rpcError: false,
  status: null as Record<string, unknown> | null,
  signOuts: 0,
}))

vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`) } }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } } }),
      signOut: async () => { s.signOuts++ },
    },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: s.profile, error: s.profileError }) }) }) }),
    rpc: async () => (s.rpcError ? { data: null, error: { message: 'down' } } : { data: s.status ? [s.status] : [], error: null }),
  }),
}))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async (role?: string) => (role === 'champion' ? '/champion/login' : '/login') }))
vi.mock('@/lib/notifications.server', () => ({ loadBell: async () => ({}) }))
vi.mock('@/lib/keep-signed-in.server', () => ({ currentSignIn: async () => ({ signedInAt: null, keepSignedIn: false }) }))
vi.mock('@/components/dashboard-client-layout', () => ({
  DashboardClientLayout: ({ children }: { children: unknown }) => h('div', { 'data-testid': 'dashboard' }, children as never),
}))

import DashboardLayout from '@/app/(dashboard)/layout'

const run = async () => (await DashboardLayout({ children: h('p', null, 'page') })) as ReactElement

beforeEach(() => { s.profile = null; s.profileError = null; s.rpcError = false; s.status = null; s.signOuts = 0 })
afterEach(cleanup)

describe('Dashboard layout: profile lookup (HMM-637)', () => {
  it('a database fault → "Something went wrong" with Try again; not signed out', async () => {
    s.profileError = { code: '08006' }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(await run())
    expect(screen.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeTruthy()
    expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(s.signOuts).toBe(0)
  })

  it('no profile row and the status check also fails → the same message, not signed out', async () => {
    s.profileError = { code: 'PGRST116' }
    s.rpcError = true
    render(await run())
    expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy()
    expect(s.signOuts).toBe(0)
  })

  it('a really inactive account keeps today\'s behaviour: signed out, sent to login with the reason', async () => {
    s.profile = { full_name: 'A', role: 'champion', is_active: false, deactivation_reason: 'manual' }
    s.status = { role: 'champion', is_active: false, deactivation_reason: 'manual', must_change_password: false }
    await expect(run()).rejects.toThrow('redirect:/champion/login?error=account_inactive')
    expect(s.signOuts).toBe(1)
  })

  it('a missing profile (hidden: club inactive) keeps today\'s behaviour', async () => {
    s.profileError = { code: 'PGRST116' }
    s.status = { role: 'champion', is_active: false, deactivation_reason: 'club_deactivated', must_change_password: false }
    await expect(run()).rejects.toThrow('redirect:/champion/login?error=club_inactive')
    expect(s.signOuts).toBe(1)
  })

  it('an active account → the dashboard renders', async () => {
    s.profile = { full_name: 'A', role: 'champion', is_active: true, deactivation_reason: null }
    render(await run())
    expect(screen.getByTestId('dashboard')).toBeTruthy()
    expect(screen.getByText('page')).toBeTruthy()
  })
})
