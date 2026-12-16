import { describe, expect, it } from 'vitest'
import {
  KEEP_SIGNED_IN_MAX_AGE_MS, idleState, isKeptSignIn, sessionEnded, signInIdFromAccessToken,
} from '@/lib/session-policy'

// HMM-494: "Keep me signed in" for Champions.
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const T0 = Date.UTC(2026, 11, 16, 4, 0, 0)
const token = (payload: object) => `x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.y`
const mine = token({ session_id: 'sign-in-1', amr: [{ method: 'password', timestamp: T0 / 1000 }] })

describe('limits with the box ticked', () => {
  it('is 7 days', () => expect(KEEP_SIGNED_IN_MAX_AGE_MS).toBe(7 * DAY))

  it.each([28 * MIN, 29 * MIN, 30 * MIN, 31 * MIN, 12 * HOUR, 7 * DAY - 1])('idle for %i ms: still signed in, no warning', idle => {
    expect(sessionEnded(T0 + idle, T0, T0, true)).toBeNull()
    expect(idleState(T0 + idle, T0, T0, true)).toBe('active')
  })
  it('ends 7 days after signing in, however active', () => {
    expect(sessionEnded(T0 + 7 * DAY, T0 + 7 * DAY - 1, T0, true)).toBe('max_age')
    expect(idleState(T0 + 7 * DAY, T0 + 7 * DAY - 1, T0, true)).toBe('expired')
  })
})

describe('limits with the box not ticked (unchanged)', () => {
  it.each([
    [27 * MIN, 'active', null], [29 * MIN, 'warning', null], [30 * MIN, 'expired', 'idle'], [31 * MIN, 'expired', 'idle'], [12 * HOUR, 'expired', 'max_age'],
  ] as const)('idle for %i ms → %s', (idle, browser, server) => {
    expect(idleState(T0 + idle, T0, T0, false)).toBe(browser)
    expect(sessionEnded(T0 + idle, T0, T0, false)).toBe(server)
  })
})

describe('browser timer and server check', () => {
  it('end the session at the same moment', () => {
    for (const keep of [true, false]) {
      for (const limit of [30 * MIN, 12 * HOUR, 7 * DAY]) {
        for (const at of [limit - 1, limit, limit + 1]) {
          for (const last of [T0, T0 + at - 1000]) {
            expect(idleState(T0 + at, last, T0, keep) === 'expired').toBe(sessionEnded(T0 + at, last, T0, keep) !== null)
          }
        }
      }
    }
  })
})

describe('isKeptSignIn', () => {
  it('applies to a Champion whose cookie names this sign-in', () => {
    expect(isKeptSignIn('sign-in-1', mine, 'champion')).toBe(true)
  })
  it.each([undefined, null, '', 'true', 'on', 'sign-in-0'])('cookie %j → normal limits', cookie => {
    expect(isKeptSignIn(cookie, mine, 'champion')).toBe(false)
  })
  it.each(['super_admin', 'gatekeeper', null, undefined])('role %j → normal limits, even with a matching cookie', role => {
    expect(isKeptSignIn('sign-in-1', mine, role)).toBe(false)
  })
  it('unreadable token, or one without an ID or sign-in time → normal limits', () => {
    expect(isKeptSignIn('sign-in-1', 'garbage', 'champion')).toBe(false)
    expect(isKeptSignIn('sign-in-1', null, 'champion')).toBe(false)
    expect(isKeptSignIn('sign-in-1', token({ amr: [{ timestamp: 1 }] }), 'champion')).toBe(false)
    expect(isKeptSignIn('sign-in-1', token({ session_id: 'sign-in-1' }), 'champion')).toBe(false)
    expect(signInIdFromAccessToken(token({ session_id: 5 }))).toBeNull()
    expect(signInIdFromAccessToken(token(null as unknown as object))).toBeNull()
  })
})
