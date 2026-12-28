// The two web portals (Super Admin and Champion). Safe to import from both
// client and server code — no secrets here.
export type Portal = 'super_admin' | 'champion'

export function parsePortal(value: unknown): Portal {
  return value === 'champion' ? 'champion' : 'super_admin'
}

export const LOGIN_PATH: Record<Portal, string> = {
  super_admin: '/login',
  champion: '/champion/login',
}

// HMM-353: someone who signs in at the other portal's page is signed out and
// sent to their own login page, which explains why. Keyed by the page they
// are sent to.
export const WRONG_PORTAL_ERROR: Record<Portal, string> = {
  super_admin: 'used_champion_login',
  champion: 'used_super_admin_login',
}
export const WRONG_PORTAL_MESSAGE: Record<Portal, string> = {
  super_admin: 'That was the Champion sign-in. Please sign in here with your Super Admin account.',
  champion: 'That was the Super Admin sign-in. Please sign in here with your Champion account.',
}

export const FORGOT_PASSWORD_PATH: Record<Portal, string> = {
  super_admin: '/forgot-password',
  champion: '/champion/forgot-password',
}

// Asks "Which portal do you use?" when a reset link can't be used and this
// browser holds no clue which portal it was for (HMM-539).
export const WHICH_PORTAL_PATH = '/which-portal'

export type LinkProblem = 'expired' | 'other_browser'

/** Address part that tells the forgot-password pages what went wrong. */
export function linkProblemQuery(problem: LinkProblem): string {
  return problem === 'other_browser' ? '?error=link_expired&reason=other_browser' : '?error=link_expired'
}

/**
 * Where to ask for a new reset link: the portal the link was requested from,
 * else the portal this browser last signed in through, else the neutral choice.
 * Works from this browser's cookies only, never from the account, so it can't
 * reveal which portal an email belongs to.
 */
export function newLinkPath(opts: { requestedFrom?: string | null; hint?: string | null; problem?: LinkProblem }): string {
  const portal = [opts.requestedFrom, opts.hint].find((v): v is Portal => v === 'super_admin' || v === 'champion')
  return `${portal ? FORGOT_PASSWORD_PATH[portal] : WHICH_PORTAL_PATH}${linkProblemQuery(opts.problem ?? 'expired')}`
}

// Which portal an account role signs in through. Gatekeepers are
// mobile-only, so they have no web portal at all.
export function portalForRole(role: string | null | undefined): Portal | null {
  if (role === 'super_admin') return 'super_admin'
  if (role === 'champion') return 'champion'
  return null
}

// Remembers which portal this browser last signed in through, so a redirect to
// login after sign-out or an expired session lands on that portal's login
// page (sheet row 58). Not a secret and not used for access decisions.
export const PORTAL_HINT_COOKIE = 'hmm_portal'

/**
 * The login page to send someone to. A /champion path, or a browser that last
 * signed in as a Champion, goes to the Champion login; everything else to the
 * Super Admin login.
 */
export function loginPathFor(opts: { pathname?: string | null; role?: string | null; hint?: string | null }): string {
  const fromRole = portalForRole(opts.role)
  if (fromRole) return LOGIN_PATH[fromRole]
  if (opts.pathname && (opts.pathname === '/champion' || opts.pathname.startsWith('/champion/'))) return LOGIN_PATH.champion
  if (opts.pathname && (opts.pathname === '/super-admin' || opts.pathname.startsWith('/super-admin/'))) return LOGIN_PATH.super_admin
  return opts.hint === 'champion' ? LOGIN_PATH.champion : LOGIN_PATH.super_admin
}
