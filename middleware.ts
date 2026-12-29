import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { PORTAL_HINT_COOKIE, loginPathFor } from '@/lib/portals'
import { KEEP_SIGNED_IN_COOKIE, LAST_ACTIVE_COOKIE, SESSION_MAX_AGE_MS, isKeptSignIn, sessionEnded, signedInAtFromAccessToken } from '@/lib/session-policy'
import { fetchAccountStatus, inactiveLoginError, isAllowedIn, type AccountStatus } from '@/lib/auth/account-status'
import { endedSessionReason } from '@/lib/auth/ended-session'
import { MFA_PATH, currentAssuranceLevel, roleNeedsMfa } from '@/lib/auth/mfa'
import { SECURITY_HEADERS, buildCsp, newNonce } from '@/lib/security-headers'
import { profileLookupErrorResponse } from '@/lib/auth/profile-lookup-error-page'

// '/.well-known/' (app-link files) and '/mobile/' (the reset-link fallback page)
// must be reachable signed out — Security Finding 9. /api/cron/ routes check
// their own secret (CRON_SECRET) instead of a session. /api/mobile/ routes
// (Fix 3) check the app's own access token, or need none (sign-in, forgot).
const PUBLIC_PREFIXES = ['/login', '/champion/login', '/forgot-password', '/champion/forgot-password', '/which-portal', '/reset-password', '/auth/', '/.well-known/', '/mobile/', '/api/cron/', '/api/mobile/']

// Sign-in pages an already-authenticated user gets bounced away from.
const AUTH_PAGES = ['/login', '/champion/login', '/forgot-password', '/champion/forgot-password', '/which-portal']

// Review Finding 13c: every page gets a Content-Security-Policy with a fresh
// nonce. It's put on the request too, so Next.js finds the nonce while
// rendering and adds it to its own scripts; and on every response (pages and
// redirects), with the fixed security headers.
export async function middleware(request: NextRequest) {
  const csp = buildCsp({
    nonce: newNonce(),
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    isDev: process.env.NODE_ENV === 'development',
  })
  request.headers.set('content-security-policy', csp)
  const response = await handleRequest(request)
  response.headers.set('Content-Security-Policy', csp)
  for (const { key, value } of SECURITY_HEADERS) response.headers.set(key, value)
  return response
}

async function handleRequest(request: NextRequest) {
  // Must be created before any other logic so cookie refresh always runs
  let supabaseResponse = NextResponse.next({ request })
  // The cookies as the browser sent them: getUser() below may clear the
  // sign-in cookies on the request when the session no longer exists (HMM-566).
  const cookiesAsSent = request.cookies.getAll()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session — MUST be called before any redirects
  const { data: { user } } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl
  const isPublic = PUBLIC_PREFIXES.some(p => pathname.startsWith(p))
  // Sheet row 58: send people to their own portal's login page.
  const loginUrl = (query = '') =>
    new URL(`${loginPathFor({ pathname, hint: request.cookies.get(PORTAL_HINT_COOKIE)?.value })}${query}`, request.url)

  // Root → login
  if (pathname === '/') {
    return NextResponse.redirect(loginUrl())
  }

  // Protected route, not authenticated → login
  if (!user && !isPublic) {
    // HMM-501: a server action can't follow an ordinary redirect (the page
    // shows an error instead). Answer the way Next.js answers when an action
    // calls redirect(), so the browser opens the login page. The action itself
    // is never run. The header is internal to Next.js: re-check on upgrades.
    if (request.method === 'POST' && request.headers.has('next-action')) {
      return new NextResponse(null, { status: 200, headers: { 'x-action-redirect': `${loginUrl().pathname};push`, 'cache-control': 'no-store' } })
    }
    // HMM-566: deactivation (by hand or by pausing the club) deletes the
    // person's sessions at once, so they arrive here, not at the status check
    // below. Say why, if their old sign-in proves who they are.
    const reason = await endedSessionReason(supabase, cookiesAsSent)
    if (reason) {
      const res = NextResponse.redirect(loginUrl(`?error=${reason}`))
      supabaseResponse.cookies.getAll().forEach(c => res.cookies.set(c))
      return res
    }
    return NextResponse.redirect(loginUrl())
  }

  // Sheet row 5: the server-side half of the session limits (the browser
  // shows the warning; this catches closed, frozen or tampered tabs).
  // Idle = no request for 30 minutes; maximum = 12 hours after sign-in. A
  // Champion who ticked "Keep me signed in" has no idle limit and 7 days.
  let account: Awaited<ReturnType<typeof fetchAccountStatus>> | null = null
  // HMM-566: a background prefetch must never be the request that signs the
  // user out. Its redirect (with the reason in the address) is thrown away,
  // so the real click that follows would find no session and open the plain
  // login page without saying why. A prefetch gets the redirect but leaves
  // the session alone; the next real request signs out and shows the reason.
  const isPrefetch = request.headers.get('next-router-prefetch') === '1' || request.headers.get('purpose') === 'prefetch'
  if (user) {
    const now = Date.now()
    const { data: { session } } = await supabase.auth.getSession()
    const signedInAt = signedInAtFromAccessToken(session?.access_token)
    const raw = Number(request.cookies.get(LAST_ACTIVE_COOKIE)?.value)
    // A clock older than this sign-in belongs to an earlier session (e.g. a
    // password-reset link opened in a browser that was closed while signed in).
    const lastActive = Number.isFinite(raw) && raw > 0 && (signedInAt === null || raw >= signedInAt) ? raw : null
    let ended = sessionEnded(now, lastActive, signedInAt)
    const keepCookie = request.cookies.get(KEEP_SIGNED_IN_COOKIE)?.value
    if (ended && keepCookie) {
      // The role comes from the database, never the cookie, so a Super Admin
      // can't get the longer limit. If it can't be read, the normal limits apply.
      account = await fetchAccountStatus(supabase)
      const role = account.ok ? account.status?.role : null
      ended = sessionEnded(now, lastActive, signedInAt, isKeptSignIn(keepCookie, session?.access_token, role))
    }
    if (ended && isPrefetch) return NextResponse.redirect(loginUrl('?error=session_expired'))
    if (ended) {
      await supabase.auth.signOut({ scope: 'local' })
      // A server action (including the browser's own idle sign-out, which
      // fires at the same moment) can't follow a redirect — it would show an
      // error screen. Let it through signed out: the action finds no user and
      // redirects to the login page itself.
      if (request.method === 'POST' && request.headers.has('next-action')) {
        clearSessionCookies(supabaseResponse)
        return supabaseResponse
      }
      const res = NextResponse.redirect(loginUrl('?error=session_expired'))
      // Carry over the cleared Supabase auth cookies.
      supabaseResponse.cookies.getAll().forEach(c => res.cookies.set(c))
      clearSessionCookies(res)
      return res
    }
    // Background prefetches aren't the user doing anything.
    if (!isPrefetch || lastActive === null) {
      supabaseResponse.cookies.set(LAST_ACTIVE_COOKIE, String(now), {
        httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_MAX_AGE_MS / 1000,
      })
    }
  }

  // Security Finding 2: account status is checked on every request, not only
  // at login, so a user deactivated mid-session loses access on their next
  // click (server actions included — they are requests too). Skipped on the
  // public reset-password / auth-callback pages, which read no data.
  let profile: AccountStatus | null = null
  // HMM-637: neither the status check nor the profile could be read.
  let profileLookupFailed = false
  if (user && (!isPublic || AUTH_PAGES.includes(pathname))) {
    const result = account ?? await fetchAccountStatus(supabase)
    if (result.ok && !isAllowedIn(result.status) && isPrefetch && !isPublic) {
      return NextResponse.redirect(loginUrl(`?error=${inactiveLoginError(result.status)}`))
    }
    if (result.ok && !isAllowedIn(result.status)) {
      await supabase.auth.signOut({ scope: 'local' })
      // Already on a sign-in page, or a server action (can't follow a
      // redirect): continue signed out — the page shows the login form, the
      // action's own guard finds no user.
      if (isPublic || (request.method === 'POST' && request.headers.has('next-action'))) {
        clearSessionCookies(supabaseResponse)
        return supabaseResponse
      }
      const res = NextResponse.redirect(loginUrl(`?error=${inactiveLoginError(result.status)}`))
      supabaseResponse.cookies.getAll().forEach(c => res.cookies.set(c))
      clearSessionCookies(res)
      return res
    }
    // On a database error the request continues; the database rules
    // (is_active_user) still refuse a deactivated account.
    if (result.ok) profile = result.status
    else {
      const { data, error } = await supabase.from('profiles').select('role, is_active, deactivation_reason, must_change_password').eq('id', user.id).maybeSingle()
      profile = (data as AccountStatus | null) ?? null
      // HMM-637: with the status check down, no profile is not proof of a
      // missing or inactive account. Without a role the role gates below
      // would send the person round in circles, so say something went wrong.
      profileLookupFailed = !!error || !profile
    }
  }

  const needsRole =
    user &&
    (AUTH_PAGES.includes(pathname) ||
     pathname.startsWith('/super-admin') || pathname.startsWith('/champion') ||
     pathname === '/set-password' || pathname === MFA_PATH)

  if (needsRole && profileLookupFailed) {
    // Not signed out. A sign-in page still shows; a server action's own guard
    // decides; any other page says something went wrong, with "Try again".
    if (AUTH_PAGES.includes(pathname) || (request.method === 'POST' && request.headers.has('next-action'))) {
      return supabaseResponse
    }
    return withCookies(profileLookupErrorResponse(request.nextUrl), supabaseResponse)
  }

  if (needsRole) {
    const mustSetPassword = profile?.must_change_password === true
    // Review Finding 8: a Super Admin's session must pass two-step
    // verification (authenticator code) before any Super Admin page or
    // server action. The database refuses them until then too.
    const needsMfa = roleNeedsMfa(profile?.role) && (await currentAssuranceLevel(supabase)) !== 'aal2'
    const home = profile?.role === 'champion' ? '/champion' : '/super-admin'
    const destination = needsMfa ? MFA_PATH : home

    // Authenticated user hitting auth pages → send to their dashboard, or
    // to the forced password screen first if they haven't set a real
    // password yet. This applies regardless of which login route (admin or
    // Champion) they landed on — an already-signed-in user just gets bounced
    // to their own dashboard, not blocked; the portal mismatch check that
    // actually blocks a login attempt lives in loginAction itself, since
    // that's the only place that sees which portal was submitted vs. the
    // resulting account's real role.
    if (AUTH_PAGES.includes(pathname)) {
      return withCookies(NextResponse.redirect(new URL(mustSetPassword ? '/set-password' : destination, request.url)), supabaseResponse)
    }

    // Forced first-login password change (Champions/Gatekeepers created
    // with a temporary password) — blocks every dashboard route until
    // must_change_password is cleared. /reset-password and /auth/* stay
    // reachable throughout (PUBLIC_PREFIXES, checked earlier above) since
    // "Forgot Password" is a legitimate way to satisfy this same
    // requirement without knowing the temporary password.
    if (mustSetPassword && pathname !== '/set-password') {
      return withCookies(NextResponse.redirect(new URL('/set-password', request.url)), supabaseResponse)
    }
    if (!mustSetPassword && pathname === '/set-password') {
      return withCookies(NextResponse.redirect(new URL(destination, request.url)), supabaseResponse)
    }

    if (pathname === MFA_PATH) {
      return needsMfa ? supabaseResponse : withCookies(NextResponse.redirect(new URL(home, request.url)), supabaseResponse)
    }
    if (needsMfa) {
      // A server action can't follow a redirect; its own guard refuses it.
      if (request.method === 'POST' && request.headers.has('next-action')) return supabaseResponse
      return withCookies(NextResponse.redirect(new URL(MFA_PATH, request.url)), supabaseResponse)
    }

    // Role-gate the dashboard route groups themselves — RLS already scopes
    // the underlying data per role, but pages under the wrong role's route
    // group have no other guard, so a Champion could otherwise browse
    // straight into Super Admin screens (and vice versa) by URL.
    if (pathname.startsWith('/super-admin') && profile?.role !== 'super_admin') {
      return withCookies(NextResponse.redirect(new URL(destination, request.url)), supabaseResponse)
    }
    if (pathname.startsWith('/champion') && profile?.role !== 'champion') {
      return withCookies(NextResponse.redirect(new URL(destination, request.url)), supabaseResponse)
    }
  }

  return supabaseResponse
}

function clearSessionCookies(res: NextResponse) {
  res.cookies.delete(LAST_ACTIVE_COOKIE)
  res.cookies.delete(KEEP_SIGNED_IN_COOKIE)
}

// Keep refreshed auth cookies and the idle clock on a redirect response.
function withCookies(res: NextResponse, from: NextResponse) {
  from.cookies.getAll().forEach(c => res.cookies.set(c))
  return res
}

// Review Finding 13c: the dots are escaped twice ('\\.'). Written as '\.' in
// a JS string the backslash vanished, so ".*.(?:svg|png…)$" skipped this
// middleware — sign-in, role, account and session checks — for ANY path that
// merely ended in those letters (e.g. /super-admin/champions/xpng opened the
// Champion detail page with no role check). Only real files with those
// extensions, Next.js's own static files and the favicon skip it now.
// (Next.js reads this as a literal: keep it a plain string.)
export const config = {
  matcher: ['/((?!_next/static/|_next/image|favicon\\.ico$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
