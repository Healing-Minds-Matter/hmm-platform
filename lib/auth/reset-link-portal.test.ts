// HMM-539: an unusable reset link leads back to the person's own portal.
// Runs the real callback, reset page and Supabase client against a fake
// Supabase server and one cookie jar per browser.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServerClient } from '@supabase/ssr'
import { NextRequest } from 'next/server'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only-secret'
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.test'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
  return { jar: new Map<string, { value: string; expires: number }>(), role: 'champion', codeUsed: false, tokenCalls: 0 }
})
const store = {
  get: (name: string) => {
    const c = h.jar.get(name)
    return c && c.expires > Date.now() ? { name, value: c.value } : undefined
  },
  getAll: () => [...h.jar.keys()].flatMap(name => store.get(name) ?? []),
  set: (name: string, value: string, o?: { maxAge?: number }) => { h.jar.set(name, { value, expires: Date.now() + (o?.maxAge ?? 1e9) * 1000 }) },
}
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => store }))
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`) } }))
vi.mock('@/actions/auth', () => ({ resetPasswordAction: vi.fn() }))

import { GET } from '@/app/auth/callback/route'
import WhichPortalPage from '@/app/(auth)/which-portal/page'
import { RESET_GRANT_MAX_AGE_SECONDS, RESET_PORTAL_COOKIE } from '@/lib/password-reset-grant.server'
import { PORTAL_HINT_COOKIE, newLinkPath, type Portal } from '@/lib/portals'

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url')
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-supabase-api-version': '2024-01-01' } })
const user = { id: 'user-1', email: 'zz@example.com', aud: 'authenticated' }

async function fakeSupabase(input: string | URL | Request): Promise<Response> {
  const { pathname } = new URL(input instanceof Request ? input.url : input)
  if (pathname === '/auth/v1/recover') return reply({})
  if (pathname === '/auth/v1/user') return reply(user)
  if (pathname === '/rest/v1/profiles') return reply({ role: h.role })
  if (pathname === '/auth/v1/token') {
    h.tokenCalls++
    if (h.codeUsed) return reply({ code: 'flow_state_not_found', message: 'used' }, 404)
    h.codeUsed = true
    const exp = Math.floor(Date.now() / 1000) + 7200
    return reply({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, session_id: 's1', exp })}.c2ln`, refresh_token: 'r', token_type: 'bearer', expires_in: 7200, expires_at: exp, user })
  }
  throw new Error(`unexpected request: ${pathname}`)
}

/** What asking for a link leaves in this browser. */
async function askForLink(portal: Portal) {
  store.set(RESET_PORTAL_COOKIE, portal, { maxAge: RESET_GRANT_MAX_AGE_SECONDS })
  const client = createServerClient('http://supabase.test', 'anon', {
    cookies: { getAll: () => store.getAll(), setAll: list => list.forEach(c => store.set(c.name, c.value, c.options)) },
  })
  const { error } = await client.auth.resetPasswordForEmail(user.email)
  expect(error).toBeNull()
}
const otherBrowser = () => h.jar.clear()
const signedInBefore = (portal: Portal) => store.set(PORTAL_HINT_COOKIE, portal)
const minutesLater = (n: number) => vi.setSystemTime(Date.now() + n * 60_000)

async function open(qs: string) {
  const res = await GET(new NextRequest(`http://localhost:3000/auth/callback?${qs}`))
  return res.headers.get('location')!.replace('http://localhost:3000', '')
}
const VALID = 'next=/reset-password&code=abc'
const DEAD = 'next=/reset-password&error=access_denied&error_code=otp_expired'

/** Opens /reset-password: the redirect target, or 'form'. (preview moved the page out of (auth).) */
async function openResetPage() {
  const file = ['app/reset-password/page.tsx', 'app/(auth)/reset-password/page.tsx'].find(f => existsSync(f))!
  const { default: Page } = await import(/* @vite-ignore */ resolve(file))
  try {
    await Page()
    return 'form'
  } catch (e) {
    const to = (e as Error).message.match(/^redirect:(.*)$/)?.[1]
    if (!to) throw e
    return to
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T00:00:00Z') })
  vi.stubGlobal('fetch', vi.fn(fakeSupabase))
  Object.assign(h, { codeUsed: false, tokenCalls: 0 })
  h.jar.clear()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe.each([
  ['champion', '/champion/forgot-password', 'super_admin'],
  ['super_admin', '/forgot-password', 'champion'],
] as const)('%s', (portal, forgot, otherPortal) => {
  beforeEach(() => { h.role = portal })

  it('same browser, valid link → the new-password form', async () => {
    await askForLink(portal)
    expect(await open(VALID)).toBe('/reset-password')
    expect(await openResetPage()).toBe('form')
  })

  it('expired link → own portal', async () => {
    await askForLink(portal)
    minutesLater(16)
    expect(await open(DEAD)).toBe(`${forgot}?error=link_expired`)
  })

  it('already-used link → own portal', async () => {
    await askForLink(portal)
    await open(VALID)
    expect(await open(DEAD)).toBe(`${forgot}?error=link_expired`)
  })

  it('code refused by Supabase → own portal', async () => {
    await askForLink(portal)
    h.codeUsed = true
    expect(await open(VALID)).toBe(`${forgot}?error=link_expired`)
    expect(h.tokenCalls).toBe(1)
  })

  it('after 30 minutes, signed in here before → own portal', async () => {
    signedInBefore(portal)
    await askForLink(portal)
    minutesLater(31)
    expect(await open(DEAD)).toBe(`${forgot}?error=link_expired`)
    expect(await openResetPage()).toBe(`${forgot}?error=link_expired`)
  })

  it('after 30 minutes, never signed in here → asked which portal', async () => {
    await askForLink(portal)
    minutesLater(31)
    expect(await open(DEAD)).toBe('/which-portal?error=link_expired')
  })

  it('form left open for over 30 minutes → a new link is needed', async () => {
    signedInBefore(portal)
    await askForLink(portal)
    await open(VALID)
    minutesLater(31)
    expect(await openResetPage()).toBe(`${forgot}?error=link_expired`)
  })

  it('other browser, signed in there before → own portal, told why; no session is created', async () => {
    await askForLink(portal)
    otherBrowser()
    signedInBefore(portal)
    expect(await open(VALID)).toBe(`${forgot}?error=link_expired&reason=other_browser`)
    expect(h.tokenCalls).toBe(0)
    expect(await openResetPage()).toBe(`${forgot}?error=link_expired`)
  })

  it('other browser, never signed in there → asked which portal, told why', async () => {
    await askForLink(portal)
    otherBrowser()
    expect(await open(VALID)).toBe('/which-portal?error=link_expired&reason=other_browser')
    expect(await open(DEAD)).toBe('/which-portal?error=link_expired')
  })

  it('the page the link was asked from wins over the last sign-in', async () => {
    signedInBefore(otherPortal)
    await askForLink(portal)
    expect(await open(DEAD)).toBe(`${forgot}?error=link_expired`)
  })

  it('link with nothing in it → own portal, with the message', async () => {
    signedInBefore(portal)
    expect(await open('next=/reset-password')).toBe(`${forgot}?error=link_expired`)
  })
})

it('no cookies at all: the reset page asks which portal', async () => {
  expect(await openResetPage()).toBe('/which-portal?error=link_expired')
})

it('a tampered cookie is ignored', () => {
  expect(newLinkPath({ requestedFrom: '//evil.example', hint: 'champion' })).toBe('/champion/forgot-password?error=link_expired')
  expect(newLinkPath({ requestedFrom: 'gatekeeper', hint: '' })).toBe('/which-portal?error=link_expired')
})

describe('/which-portal', () => {
  const html = async (q: { error?: string; reason?: string }) => renderToStaticMarkup(await WhichPortalPage({ searchParams: Promise.resolve(q) }))

  it('offers both portals and keeps the reason', async () => {
    const page = await html({ error: 'link_expired', reason: 'other_browser' })
    expect(page).toContain('href="/champion/forgot-password?error=link_expired&amp;reason=other_browser"')
    expect(page).toContain('href="/forgot-password?error=link_expired&amp;reason=other_browser"')
    expect(page).toContain('only in the browser where you asked')
  })
  it('expired link → the usual message', async () => {
    expect(await html({ error: 'link_expired' })).toContain('has expired or has already been used')
  })
  it('opened directly, or with an unknown error → no message', async () => {
    for (const q of [{}, { error: '<b>x</b>' }]) expect(await html(q)).not.toContain('role="alert"')
  })
})
