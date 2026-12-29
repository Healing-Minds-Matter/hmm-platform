import { describe, it, expect, vi } from 'vitest'
import { createChunks, stringToBase64URL } from '@supabase/ssr'
import { accessTokenFromCookies, endedSessionReason, ENDED_SESSION_MAX_AGE_S } from './ended-session'

const KEY = 'sb-abcref-auth-token'
const NOW = Date.UTC(2026, 11, 29, 10, 0, 0)
const nowS = Math.floor(NOW / 1000)

function authCookies(accessToken: string, { base64 = true, chunkSize }: { base64?: boolean; chunkSize?: number } = {}) {
  const json = JSON.stringify({ access_token: accessToken, refresh_token: 'r', expires_at: nowS - 60 })
  const value = base64 ? 'base64-' + stringToBase64URL(json) : json
  return createChunks(KEY, value, chunkSize).map(({ name, value }) => ({ name, value }))
}

function client(result: { sub?: string; iat?: number } | 'error') {
  const getClaims = vi.fn(async () =>
    result === 'error'
      ? { data: null, error: new Error('Invalid JWT signature') }
      : { data: { claims: result }, error: null })
  return { auth: { getClaims } } as unknown as Parameters<typeof endedSessionReason>[0] & { auth: { getClaims: typeof getClaims } }
}

describe('accessTokenFromCookies', () => {
  it('reads the token from a base64 cookie', async () => {
    expect(await accessTokenFromCookies(authCookies('tok.en.1'))).toBe('tok.en.1')
  })
  it('reads the token from a plain cookie', async () => {
    expect(await accessTokenFromCookies(authCookies('tok.en.2', { base64: false }))).toBe('tok.en.2')
  })
  it('joins a cookie split into chunks', async () => {
    const long = 'x'.repeat(5000)
    const cookies = authCookies(long, { chunkSize: 1000 })
    expect(cookies.length).toBeGreaterThan(1)
    expect(await accessTokenFromCookies(cookies)).toBe(long)
  })
  it('gives null with no sign-in cookie, or a broken one', async () => {
    expect(await accessTokenFromCookies([{ name: 'hmm_portal', value: 'champion' }])).toBeNull()
    expect(await accessTokenFromCookies([{ name: KEY, value: 'base64-%%%' }])).toBeNull()
    expect(await accessTokenFromCookies([{ name: KEY, value: '{"no_token":1}' }])).toBeNull()
  })
})

describe('endedSessionReason', () => {
  const recent = { sub: 'user-1', iat: nowS - 3600 }

  it('says the club is inactive for someone paused with their club', async () => {
    const lookup = vi.fn(async () => ({ is_active: false, deactivation_reason: 'club_deactivated' as const }))
    const c = client(recent)
    expect(await endedSessionReason(c, authCookies('t'), { now: NOW, lookup })).toBe('club_inactive')
    expect(c.auth.getClaims).toHaveBeenCalledWith('t', { allowExpired: true })
    expect(lookup).toHaveBeenCalledWith('user-1')
  })

  it('says the account is inactive for someone deactivated by hand', async () => {
    const lookup = async () => ({ is_active: false, deactivation_reason: 'manual' as const })
    expect(await endedSessionReason(client(recent), authCookies('t'), { now: NOW, lookup })).toBe('account_inactive')
  })

  it('gives null for an active account (the session ended some other way)', async () => {
    const lookup = async () => ({ is_active: true, deactivation_reason: null })
    expect(await endedSessionReason(client(recent), authCookies('t'), { now: NOW, lookup })).toBeNull()
  })

  it('never looks anyone up when the token signature does not check out', async () => {
    const lookup = vi.fn()
    expect(await endedSessionReason(client('error'), authCookies('t'), { now: NOW, lookup })).toBeNull()
    expect(lookup).not.toHaveBeenCalled()
  })

  it('ignores a token issued more than 7 days ago', async () => {
    const lookup = vi.fn()
    const old = { sub: 'user-1', iat: nowS - ENDED_SESSION_MAX_AGE_S - 1 }
    expect(await endedSessionReason(client(old), authCookies('t'), { now: NOW, lookup })).toBeNull()
    expect(lookup).not.toHaveBeenCalled()
  })

  it('does nothing without a sign-in cookie', async () => {
    const c = client(recent)
    expect(await endedSessionReason(c, [], { now: NOW, lookup: vi.fn() })).toBeNull()
    expect(c.auth.getClaims).not.toHaveBeenCalled()
  })

  it('gives null when the lookup fails or finds no profile', async () => {
    expect(await endedSessionReason(client(recent), authCookies('t'), { now: NOW, lookup: async () => null })).toBeNull()
    expect(await endedSessionReason(client(recent), authCookies('t'), { now: NOW, lookup: async () => { throw new Error('down') } })).toBeNull()
  })
})
