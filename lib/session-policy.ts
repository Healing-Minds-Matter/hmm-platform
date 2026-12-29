// Web portal session rules (Story 1.4, sheet row 5). One place for the values:
// the browser timer (hooks/use-session-timeout.ts) and the server check
// (middleware.ts) both read them from here.
//
// Before 2026-11 the portal used a 20-minute idle timeout with no maximum
// session length, timed separately in each browser tab, so an idle second tab
// signed the user out while they were working in another one.

/** Signed out after this long with no activity. */
export const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000
/** The "Stay signed in" warning appears this long before the idle sign-out. */
export const SESSION_WARNING_MS = 2 * 60 * 1000
/** Signed out this long after signing in, however active the user is. */
export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000
/** HMM-573: the "you'll be signed out at HH:MM" notice shows this long before the 12-hour limit. */
export const MAX_AGE_NOTICE_MS = 5 * 60 * 1000
/**
 * The limit for a Champion who ticked "Keep me signed in" (HMM-494): no idle
 * sign-out, and a new sign-in this long after signing in, however often they
 * visit. Super Admins always get the normal limits above.
 */
export const KEEP_SIGNED_IN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/**
 * HMM-638: Supabase refuses a password change when this sign-in is older than
 * this ("Secure password change"). Only a "Keep me signed in" Champion can get
 * there; the fix is to sign out and sign in again.
 */
export const PASSWORD_CHANGE_RECENT_SIGN_IN_MS = 24 * 60 * 60 * 1000

/** Whether this sign-in is too old to change the password. Unknown time: no. */
export function signInTooOldForPasswordChange(now: number, signedInAt: number | null): boolean {
  return signedInAt !== null && now - signedInAt >= PASSWORD_CHANGE_RECENT_SIGN_IN_MS
}

/** httpOnly cookie holding the time (ms since epoch) of the user's last request. */
export const LAST_ACTIVE_COOKIE = 'hmm_last_active'
/**
 * httpOnly cookie set when "Keep me signed in" was ticked. It holds the ID of
 * that one sign-in, so a leftover cookie never extends a later sign-in or
 * another person's on the same computer. Read it through isKeptSignIn().
 */
export const KEEP_SIGNED_IN_COOKIE = 'hmm_keep_signed_in'
/** localStorage key shared by every open tab: the time of the user's last activity. */
export const LAST_ACTIVITY_STORAGE_KEY = 'hmm:last-activity'

export type SessionEnd = 'idle' | 'max_age' | null

/**
 * Whether a session has ended, and why. `lastActiveAt`/`signedInAt` are ms
 * since epoch; a missing value never ends the session on its own.
 * `keepSignedIn` comes from isKeptSignIn().
 */
export function sessionEnded(now: number, lastActiveAt: number | null, signedInAt: number | null, keepSignedIn = false): SessionEnd {
  const maxAge = keepSignedIn ? KEEP_SIGNED_IN_MAX_AGE_MS : SESSION_MAX_AGE_MS
  if (signedInAt !== null && now - signedInAt >= maxAge) return 'max_age'
  if (keepSignedIn) return null
  if (lastActiveAt !== null && now - lastActiveAt >= SESSION_IDLE_TIMEOUT_MS) return 'idle'
  return null
}

/** What the browser timer should show at `now`. */
export function idleState(now: number, lastActivityAt: number, signedInAt: number | null, keepSignedIn = false): 'active' | 'warning' | 'expired' {
  if (sessionEnded(now, lastActivityAt, signedInAt, keepSignedIn)) return 'expired'
  if (keepSignedIn) return 'active'
  const idleFor = now - lastActivityAt
  if (idleFor >= SESSION_IDLE_TIMEOUT_MS - SESSION_WARNING_MS) return 'warning'
  return 'active'
}

/**
 * HMM-573: when the 12-hour sign-out will happen (ms since epoch) if the
 * notice is due now, else null. "Keep me signed in" sign-ins have no 12-hour
 * limit, so never get it; an unknown sign-in time never shows it.
 */
export function maxAgeNoticeAt(now: number, signedInAt: number | null, keepSignedIn = false): number | null {
  if (keepSignedIn || signedInAt === null) return null
  const end = signedInAt + SESSION_MAX_AGE_MS
  return now >= end - MAX_AGE_NOTICE_MS && now < end ? end : null
}

/** Seconds left before the idle sign-out (never negative). */
export function secondsUntilIdleSignOut(now: number, lastActivityAt: number): number {
  return Math.max(0, Math.ceil((lastActivityAt + SESSION_IDLE_TIMEOUT_MS - now) / 1000))
}

/**
 * When this sign-in happened (ms since epoch), from the access token's `amr`
 * claim — Supabase keeps the original sign-in time there across token
 * refreshes. Null when the token can't be read.
 */
export function signedInAtFromAccessToken(accessToken: string | null | undefined): number | null {
  const amr = readClaims(accessToken)?.amr
  const stamps = Array.isArray(amr)
    ? amr.map((a: { timestamp?: unknown }) => Number(a?.timestamp)).filter((t: number) => Number.isFinite(t) && t > 0)
    : []
  if (!stamps.length) return null
  return Math.min(...stamps) * 1000
}

/**
 * The ID of this sign-in, from the access token's `session_id` claim. It stays
 * the same across token refreshes and is new for every sign-in. Null when the
 * token can't be read.
 */
export function signInIdFromAccessToken(accessToken: string | null | undefined): string | null {
  const id = readClaims(accessToken)?.session_id
  return typeof id === 'string' && id ? id : null
}

/**
 * Whether "Keep me signed in" applies: a Champion, whose cookie names this
 * very sign-in. Anything missing, unreadable or different means no, and so
 * does an unknown sign-in time (the 7 days couldn't be counted).
 */
export function isKeptSignIn(cookie: string | null | undefined, accessToken: string | null | undefined, role: string | null | undefined): boolean {
  return role === 'champion' && !!cookie
    && cookie === signInIdFromAccessToken(accessToken)
    && signedInAtFromAccessToken(accessToken) !== null
}

function readClaims(accessToken: string | null | undefined): { amr?: unknown; session_id?: unknown } | null {
  const part = accessToken?.split('.')[1]
  if (!part) return null
  try {
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')))
  } catch {
    return null
  }
}
