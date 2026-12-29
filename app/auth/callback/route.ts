import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { PORTAL_HINT_COOKIE, loginPathFor } from '@/lib/portals'
import { safeNextPath } from '@/lib/auth/safe-next'
import {
  RESET_GRANT_COOKIE,
  RESET_GRANT_MAX_AGE_SECONDS,
  RESET_SESSION_COOKIE,
  RESET_SESSION_MAX_AGE_SECONDS,
  createResetGrant,
  requestNewLinkPath,
} from '@/lib/password-reset-grant.server'

// Handles Supabase email link callbacks (password reset, magic link, etc.)
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  // HMM-354: a one-time token from the email template
  // ({{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery). It lasts
  // the full Email OTP Expiration (15 minutes) and works in any browser,
  // unlike the PKCE code, whose sign-in step Supabase ends after 5 minutes.
  // Only password-reset tokens are accepted here.
  const tokenHash = searchParams.get('type') === 'recovery' ? searchParams.get('token_hash') : null
  const cookieStore = await cookies()
  // Exact allowlist only (Security Finding 9): never redirect off-site.
  const next = safeNextPath(searchParams.get('next'), loginPathFor({ hint: cookieStore.get(PORTAL_HINT_COOKIE)?.value }))

  if (!code && !tokenHash) {
    // An expired or already-used link comes back from Supabase with
    // ?error=access_denied&error_code=otp_expired and no code. A link with
    // nothing in it is just as unusable: both ask for a new link.
    return NextResponse.redirect(new URL(await requestNewLinkPath(), request.url))
  }
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        },
      },
    }
  )

  const { data, error } = tokenHash
    ? await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash })
    : await supabase.auth.exchangeCodeForSession(code!)

  if (error || !data.session) {
    // Scenario 03: expired link / Scenario 04: already-used link
    // No code verifier: this isn't the browser that asked for the link (or the
    // link was already finished here). The verifier is a cookie in the browser
    // that asked, so a copied link can't be used anywhere else (PKCE).
    const problem = error?.code === 'pkce_code_verifier_not_found' ? 'other_browser' : 'expired'
    return NextResponse.redirect(new URL(await requestNewLinkPath(problem), request.url))
  }

  if (next === '/reset-password') {
    const sessionId = sessionIdFromAccessToken(data.session.access_token)
    if (!sessionId) {
      return NextResponse.redirect(new URL(await requestNewLinkPath(), request.url))
    }
    cookieStore.set(RESET_GRANT_COOKIE, createResetGrant(sessionId), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: RESET_GRANT_MAX_AGE_SECONDS,
    })
    // HMM-358: lets /reset-password tell a reset session apart later on.
    cookieStore.set(RESET_SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: RESET_SESSION_MAX_AGE_SECONDS,
    })
  }

  return NextResponse.redirect(new URL(next, request.url))
}

// The token was just issued to us by Supabase in this same request, so
// decoding (rather than re-verifying) its payload is safe here.
function sessionIdFromAccessToken(accessToken: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString('utf8'))
    return typeof payload.session_id === 'string' ? payload.session_id : null
  } catch {
    return null
  }
}
