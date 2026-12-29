'use server'

import { sendPasswordChangedEmail } from '@/lib/send-email'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { MFA_PATH } from '@/lib/auth/mfa'
import { createClient } from '@/lib/supabase/server'
import { syncProfileEmail } from '@/lib/email-sync.server'
import { createAdminClient } from '@/lib/supabase/admin'
import { FORGOT_PASSWORD_PATH, LOGIN_PATH, PORTAL_HINT_COOKIE, WRONG_PORTAL_ERROR, parsePortal, portalForRole, type Portal } from '@/lib/portals'
import {
  KEEP_SIGNED_IN_COOKIE, KEEP_SIGNED_IN_MAX_AGE_MS, LAST_ACTIVE_COOKIE, SESSION_MAX_AGE_MS,
  sessionEnded, signInIdFromAccessToken,
} from '@/lib/session-policy'
import { currentSignIn } from '@/lib/keep-signed-in.server'
import { loginPath } from '@/lib/login-redirect.server'
import {
  RESET_GRANT_COOKIE,
  RESET_GRANT_MAX_AGE_SECONDS,
  RESET_PORTAL_COOKIE,
  hasResetGrant,
} from '@/lib/password-reset-grant.server'
import { validatePassword } from '@/lib/password-validation'
import { isPasswordReused, recordPasswordHash } from '@/lib/password-history.server'
import { writeAuditLog } from '@/lib/audit'
import { PASSWORD_REAUTH_MESSAGE, isReauthenticationError } from '@/lib/password-reauth'
import { passwordChangeNeedsFreshSignIn } from '@/lib/password-reauth.server'
import { PWNED_PASSWORD_MESSAGE, isPwnedPassword } from '@/lib/pwned-password.server'
import { invalid, type FieldErrors } from '@/lib/form-errors'
import { siteUrl as configuredSiteUrl } from '@/lib/site-url.server'
import { withMinimumDuration } from '@/lib/auth/even-timing.server'
import { fetchAccountStatus, isAllowedIn } from '@/lib/auth/account-status'
import { cancelAccountSetupInvites } from '@/lib/account-setup.server'
import { z } from 'zod'
import {
  LOGIN_FAILED_MESSAGE,
  THROTTLE_UNAVAILABLE_MESSAGE,
  allowResetRequest,
  checkLoginAllowed,
  clearLoginFailures,
  isAuthOutage,
  normaliseEmail,
  recordLoginFailure,
  tooManyAttemptsMessage,
  trustedClientIp,
} from '@/lib/auth/throttle.server'

// Review Finding 10: sign-in and reset-request input, checked on the server.
const REQUIRED = 'required'
const EMAIL = z.string({ error: REQUIRED }).transform(normaliseEmail)
  .pipe(z.string().min(1, REQUIRED).max(254).pipe(z.email()))
const LOGIN_INPUT = z.object({
  email: EMAIL,
  password: z.string({ error: REQUIRED }).min(1, REQUIRED).max(1024),
  portal: z.enum(['super_admin', 'champion']),
  // A ticked checkbox sends 'on'; anything else counts as not ticked.
  keepSignedIn: z.unknown().transform(v => v === 'on'),
})
const RESET_REQUEST_INPUT = EMAIL

// ---------------------------------------------------------------------------
// Login — Story 1.1
// ---------------------------------------------------------------------------
export async function loginAction(
  _prev: { error?: string } | null,
  formData: FormData
) {
  const parsed = LOGIN_INPUT.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
    portal: formData.get('portal') ?? 'super_admin',
    keepSignedIn: formData.get('keep_signed_in'),
  })
  if (!parsed.success) {
    const { email, password } = parsed.error.flatten().fieldErrors
    if (email?.includes(REQUIRED) || password?.includes(REQUIRED)) return { error: 'Email and password are required.' }
    return { error: LOGIN_FAILED_MESSAGE }
  }
  const { email, password, portal, keepSignedIn } = parsed.data

  // Review Finding 10: per-account and per-IP limits, checked before the
  // password ever reaches Supabase. Unknown emails are counted the same way.
  const subject = { email, ip: await trustedClientIp() }
  const gate = await checkLoginAllowed(subject)
  if (!gate.ok) return { error: 'unavailable' in gate ? THROTTLE_UNAVAILABLE_MESSAGE : tooManyAttemptsMessage(gate.blockedUntil) }

  const supabase = await createClient()
  const { data: signIn, error: signInError } = await supabase.auth.signInWithPassword({ email, password })

  if (signInError) {
    // Supabase busy, down or unreachable: the password was never checked, so
    // it isn't counted as a failed attempt (an outage mustn't lock people out).
    if (isAuthOutage(signInError)) {
      console.error('[loginAction] sign-in service unavailable', { status: signInError.status ?? null, code: signInError.code ?? null })
      return { error: THROTTLE_UNAVAILABLE_MESSAGE }
    }
    // Scenario 02: generic error — don't reveal which field is wrong
    const blockedUntil = await recordLoginFailure({ ...subject, portal })
    return { error: blockedUntil ? tooManyAttemptsMessage(blockedUntil) : LOGIN_FAILED_MESSAGE }
  }
  await clearLoginFailures(email)

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Authentication failed. Please try again.' }

  // A confirmed self-service email change may not have reached profiles yet.
  await syncProfileEmail(user.id, user.email)

  // my_account_status(): a deactivated user can no longer read their own
  // profile row (Security Finding 2), only this.
  const account = await fetchAccountStatus(supabase)
  if (!account.ok) {
    await supabase.auth.signOut({ scope: 'local' })
    return { error: 'Sign-in failed. Please try again.' }
  }
  const profile = account.status

  // Scenario 03: deactivated account
  if (!profile || !isAllowedIn(profile)) {
    await supabase.auth.signOut({ scope: 'local' })
    if (profile?.deactivation_reason === 'club_deactivated') {
      return { error: 'Your club is currently inactive. Please contact your administrator.' }
    }
    return { error: 'Your account has been deactivated. Please contact an administrator.' }
  }

  // Two portals (this /login for Super Admin, /champion/login for Champions)
  // share this one action/form — the hidden "portal" field says which door
  // was used. A real account role mismatch (e.g. a Champion submitting the
  // Super Admin login) is blocked here with a clear redirect hint, rather
  // than silently letting them in and bouncing them to the right dashboard
  // — RLS/middleware already scope actual access by real role regardless,
  // this is purely about not letting people use the wrong door.
  if (profile.role === 'super_admin') {
    if (portal === 'champion') {
      await supabase.auth.signOut({ scope: 'local' })
      redirect(`${LOGIN_PATH.super_admin}?error=${WRONG_PORTAL_ERROR.super_admin}`)
    }
    await startSessionCookies('super_admin')
    redirect('/super-admin')
  }
  if (profile.role === 'champion') {
    if (portal === 'super_admin') {
      await supabase.auth.signOut({ scope: 'local' })
      redirect(`${LOGIN_PATH.champion}?error=${WRONG_PORTAL_ERROR.champion}`)
    }
    // "Keep me signed in" is for Champions only (HMM-494).
    await startSessionCookies('champion', keepSignedIn ? signInIdFromAccessToken(signIn?.session?.access_token) : null)
    redirect('/champion')
  }

  // Gatekeepers are mobile-only
  await supabase.auth.signOut({ scope: 'local' })
  return { error: 'This account is not authorised to access the web application.' }
}

// ---------------------------------------------------------------------------
// Forgot Password — Story 1.2
// ---------------------------------------------------------------------------
export async function forgotPasswordAction(
  _prev: { sent?: boolean } | null,
  formData: FormData
) {
  const parsedEmail = RESET_REQUEST_INPUT.safeParse(formData.get('email'))
  if (!parsedEmail.success) {
    return parsedEmail.error.issues[0]?.message === REQUIRED
      ? { sent: false, error: 'Email is required.' }
      : { sent: false, error: 'Enter a valid email address.' }
  }
  const email = parsedEmail.data
  // Release review L2: a missing site address stops here, the same for every email.
  const siteUrl = configuredSiteUrl()

  // Each portal's Forgot Password page only serves its own accounts: the
  // Super Admin page only emails Super Admins, the Champion page only
  // Champions, and neither emails Gatekeepers (mobile-only).
  const portal = parsePortal(formData.get('portal'))

  // Remembers which portal's page requested the link, so /auth/callback can
  // send an expired link back to the right Forgot Password page. Set on every
  // request (not only when a link is sent) so the response never differs.
  ;(await cookies()).set(RESET_PORTAL_COOKIE, portal, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: RESET_GRANT_MAX_AGE_SECONDS,
  })

  // Scenario 02: the response is identical whether the email is unregistered,
  // belongs to a different portal's role, or really gets a link — so this
  // page never reveals whether (or as what) an account exists. Release review
  // L5: it also takes the same time, as sending the email takes longer.
  await withMinimumDuration(() => sendResetLinkIfAllowed(email, portal, siteUrl))
  return { sent: true }
}

async function sendResetLinkIfAllowed(email: string, portal: Portal, siteUrl: string): Promise<void> {
  // Review Finding 10: at most 3 requests per account (and a per-IP limit)
  // an hour. Over the limit, nothing is sent, but the answer is the same.
  if (!(await allowResetRequest({ email, ip: await trustedClientIp() }))) return

  const admin = createAdminClient()
  const { data: matches } = await admin
    .from('profiles')
    .select('role')
    .ilike('email', escapeLikePattern(email))
    .limit(2)

  const role = matches?.length === 1 ? matches[0].role : null
  if (portalForRole(role) !== portal) return

  const supabase = await createClient()

  // redirectTo must stay exactly as registered in Supabase's Redirect URLs
  // allow-list — adding a query param here (e.g. &portal=…) made Supabase
  // reject it and fall back to the Site URL, which lands on /login. That's
  // why the portal travels in a cookie instead (above).
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
  })
  // Still shown as "sent" to the user (see above), but logged so real
  // delivery failures (SMTP errors, rate limits) aren't invisible.
  if (error) console.error('[forgotPasswordAction] reset email not sent', { status: error.status ?? null, code: error.code ?? null })
}

// Review Finding 13f: the history is read by trusted server code only; if it
// can't be read, the change is refused rather than let through unchecked.
const HISTORY_UNAVAILABLE = 'We couldn’t check your password history right now. Please try again in a moment.'
async function passwordReuseCheck(userId: string, password: string): Promise<boolean | 'unavailable'> {
  try {
    return await isPasswordReused(userId, password)
  } catch {
    return 'unavailable'
  }
}

// ilike treats % and _ as wildcards — escape them so this is an exact,
// case-insensitive email match.
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}

// ---------------------------------------------------------------------------
// Reset Password (from email link) — Story 1.2
// ---------------------------------------------------------------------------
// fieldErrors: errors tied to a form field, shown next to it (sheet row 32).
// Login and Forgot Password deliberately keep their generic, form-level errors.
export async function resetPasswordAction(
  _prev: { error?: string; fieldErrors?: FieldErrors } | null,
  formData: FormData
): Promise<{ error?: string; fieldErrors?: FieldErrors }> {
  const password = formData.get('password') as string
  const confirm  = formData.get('confirm')  as string

  // Scenario 06: passwords must match
  if (password !== confirm) return invalid('confirm', 'Passwords do not match.')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Session expired. Please request a new reset link.' }

  // Only a session that came from a reset-email link may set a password
  // without the current one — see lib/password-reset-grant.server.ts.
  if (!(await hasResetGrant())) {
    return { error: 'This reset link has expired or is no longer valid. Please request a new one.' }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email, role')
    .eq('id', user.id)
    .single()

  // Scenario 05: complexity rules
  const { valid, errors } = validatePassword(password, {
    name:  profile?.full_name,
    email: profile?.email ?? user.email,
  })
  if (!valid) return invalid('password', errors.join('\n'))

  // Scenario 07: password reuse prevention (last 5)
  const reused = await passwordReuseCheck(user.id, password)
  if (reused === 'unavailable') return { error: HISTORY_UNAVAILABLE }
  if (reused) {
    return invalid('password', 'You cannot reuse one of your last 5 passwords. Please choose a different one.')
  }
  // Fix 3: refuse a password known from data breaches.
  if (await isPwnedPassword(password)) return invalid('password', PWNED_PASSWORD_MESSAGE)

  const { error: updateError } = await supabase.auth.updateUser({ password })
  if (updateError) {
    // Review Finding 8: Supabase asks an account with two-step verification
    // to enter its authenticator code before a new password is set.
    if ((updateError as { code?: string }).code === 'insufficient_aal') redirect(`${MFA_PATH}?next=/reset-password`)
    return { error: 'Failed to reset password. The link may have expired — please request a new one.' }
  }

  // Scenario 08: record new hash, log the event; Supabase invalidates the reset link automatically
  await recordPasswordHash(user.id, password)
  // HMM-570: a reset sets the password, so any unused set-password (welcome)
  // link for this account stops working. Best effort: the database rule
  // guard_account_setup_invite already refuses them once signed into.
  await cancelAccountSetupInvites(user.id).catch(() => {
    console.error('[resetPasswordAction] could not cancel unused set-password links')
  })
  // HMM-356: one confirmation email with the Sri Lanka date and time.
  await notifyPasswordChanged(user.email, profile?.full_name)
  // HMM-195: a reset ends any sign-in lockout on this account (only the
  // account counter; the network counter is kept).
  if (user.email) await clearLoginFailures(user.email)
  await writeAuditLog({
    actorId: user.id,
    action: 'auth.password_reset',
    entityType: 'user',
    entityId: user.id,
  })

  // "Forgot Password" is a legitimate escape hatch for a Champion/Gatekeeper
  // who lost their temp-password email — it must clear the same flag
  // changePasswordAction does, or they'd still get forced to /set-password
  // after a real reset (and then fail there, since their "temporary" and
  // "new" password would be identical).
  // Server-only since Security Finding 3 (users can't change this flag themselves); runs only after the password update above succeeded.
  await createAdminClient().from('profiles').update({ must_change_password: false }).eq('id', user.id)

  // Sign out the recovery session so the redirect below actually reaches the
  // login page instead of being bounced straight to the dashboard by
  // middleware's "authenticated user hitting /login" rule.
  await supabase.auth.signOut()
  await clearSessionCookies()
  ;(await cookies()).delete(RESET_GRANT_COOKIE)

  // Back to the account's own portal — a Champion sent to the Super Admin
  // login would just be refused there by loginAction's portal check.
  const portal = portalForRole(profile?.role) ?? 'super_admin'
  redirect(`${LOGIN_PATH[portal]}?reset=success`)
}

// ---------------------------------------------------------------------------
// Change Password (authenticated) — Story 1.3
// ---------------------------------------------------------------------------
type ChangePasswordResult = { error?: string; fieldErrors?: FieldErrors; success?: boolean; reauthRequired?: true }

export async function changePasswordAction(
  _prev: ChangePasswordResult | null,
  formData: FormData
): Promise<ChangePasswordResult> {
  const currentPassword = formData.get('currentPassword') as string
  const newPassword     = formData.get('newPassword')     as string
  const confirm         = formData.get('confirm')         as string

  // Scenario 03: passwords must match
  if (newPassword !== confirm) return invalid('confirm', 'New passwords do not match.')

  // Scenario 04: new password must differ from current
  if (newPassword === currentPassword) {
    return invalid('newPassword', 'New password must be different from your current password.')
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Session expired. Please log in again.' }

  // HMM-638: Supabase refuses the change when this sign-in is too old (a
  // "Keep me signed in" Champion after 24 hours). Say so up front.
  if (await passwordChangeNeedsFreshSignIn(supabase)) return { error: PASSWORD_REAUTH_MESSAGE, reauthRequired: true }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', user.id)
    .single()

  // Scenario 02: complexity rules
  const { valid, errors } = validatePassword(newPassword, {
    name:  profile?.full_name,
    email: profile?.email ?? user.email,
  })
  if (!valid) return invalid('newPassword', errors.join('\n'))

  // Scenario 01: verify current password — generic error per story.
  // Review Finding 8: with a throwaway client, so this session isn't replaced
  // by a fresh password-only one (a Super Admin would lose their two-step
  // verification and be sent back to enter a code).
  const verifier = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
  const { error: verifyError } = await verifier.auth.signInWithPassword({
    email:    user.email!,
    password: currentPassword,
  })
  if (!verifyError) await verifier.auth.signOut({ scope: 'local' })
  if (verifyError) {
    // The message stays generic (Scenario 01). The log tells a wrong password
    // apart from an expired session or a rate limit by status and code only:
    // no email, no message text (Review Finding 13a).
    console.error('[changePasswordAction] current-password check failed', {
      status: verifyError.status ?? null,
      code: (verifyError as { code?: string }).code ?? null,
    })
    return invalid('currentPassword', 'Password change failed. Please check your current password and try again.')
  }

  // Scenario 05: reuse prevention (last 5)
  const reusedNew = await passwordReuseCheck(user.id, newPassword)
  if (reusedNew === 'unavailable') return { error: HISTORY_UNAVAILABLE }
  if (reusedNew) {
    return invalid('newPassword', 'You cannot reuse one of your last 5 passwords. Please choose a different one.')
  }
  // Fix 3: refuse a password known from data breaches.
  if (await isPwnedPassword(newPassword)) return invalid('newPassword', PWNED_PASSWORD_MESSAGE)

  const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
  if (isReauthenticationError(updateError)) return { error: PASSWORD_REAUTH_MESSAGE, reauthRequired: true }
  if (updateError) return { error: 'Failed to update password. Please try again.' }

  // Scenario 06: record hash + audit log
  await recordPasswordHash(user.id, newPassword)
  // HMM-356: one confirmation email with the Sri Lanka date and time.
  await notifyPasswordChanged(user.email, profile?.full_name)
  await writeAuditLog({
    actorId: user.id,
    action: 'auth.password_changed',
    entityType: 'user',
    entityId: user.id,
  })

  // Clears the forced-first-login flag if it was set — a harmless no-op
  // for the normal elective "change my password" flow (already false),
  // but this is also the exact same action the forced /set-password screen
  // calls after a Champion/Gatekeeper's temp password verifies correctly,
  // so this one line is what actually lifts the block. Server-only since
  // Security Finding 3: users can't change this flag themselves, so it's
  // cleared with the service-role key, and only after the current password
  // was verified and the new one saved above.
  await createAdminClient().from('profiles').update({ must_change_password: false }).eq('id', user.id)

  // Scenario 07: keep this session active, but require re-authentication on
  // every other active session/device.
  await supabase.auth.signOut({ scope: 'others' })

  return { success: true }
}

// ---------------------------------------------------------------------------
// Change sign-in email (Super Admin only) — Profile → Security & Sign-in
// ---------------------------------------------------------------------------
// A deliberate, signed-off extension of Story 3.1 Scenario 03 (which shows the
// login email as read-only): the email is still never directly editable —
// it only changes after confirmation. Safeguards: re-enter the current
// password; the new address must be unused; Supabase's "Secure email change"
// then emails a confirmation link to BOTH the current and the new address,
// and nothing changes until both are clicked. profiles.email follows via
// syncProfileEmail() once Supabase applies the change.
export async function requestEmailChangeAction(
  _prev: { error?: string; fieldErrors?: FieldErrors; success?: boolean; newEmail?: string } | null,
  formData: FormData
): Promise<{ error?: string; fieldErrors?: FieldErrors; success?: boolean; newEmail?: string }> {
  const newEmail = ((formData.get('newEmail') as string) ?? '').trim().toLowerCase()
  const password = (formData.get('currentPassword') as string) ?? ''

  if (!newEmail) return invalid('newEmail', 'New email is required.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return invalid('newEmail', 'Please enter a valid email address.')
  if (!password) return invalid('currentPassword', 'Current password is required.')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Session expired. Please log in again.' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profile?.role !== 'super_admin') return { error: 'Only Super Admins can change their sign-in email here.' }

  if (newEmail === user.email.toLowerCase()) {
    return invalid('newEmail', 'That is already your sign-in email.')
  }

  // Verify the current password with a throwaway client, so the user's real
  // session cookies aren't replaced by a fresh sign-in. Same generic message
  // as Change Password — don't say which part failed.
  const verifier = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
  const { error: verifyError } = await verifier.auth.signInWithPassword({ email: user.email, password })
  if (verifyError) return invalid('currentPassword', 'Incorrect password. Please try again.')
  await verifier.auth.signOut({ scope: 'local' })

  // Unused address only — profiles.email is UNIQUE, and a clash would
  // otherwise only surface after the confirmation links were already sent.
  const admin = createAdminClient()
  const { data: clash } = await admin
    .from('profiles')
    .select('id')
    .ilike('email', escapeLikePattern(newEmail))
    .neq('id', user.id)
    .limit(1)
  if (clash && clash.length > 0) return invalid('newEmail', 'That email is already used by another account.')

  // The "Change Email Address" email template builds its link from this
  // ({{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email_change), so it
  // opens our confirmation page rather than confirming on click — email
  // security scanners open links automatically, but don't press buttons.
  const siteUrl = configuredSiteUrl()
  const { error: updateError } = await supabase.auth.updateUser(
    { email: newEmail },
    { emailRedirectTo: `${siteUrl}/auth/confirm-email-change` }
  )
  if (updateError) {
    console.error('[requestEmailChangeAction] updateUser failed', { status: updateError.status ?? null, code: updateError.code ?? null })
    const code = (updateError as { code?: string }).code
    if (code === 'email_exists') return invalid('newEmail', 'That email is already used by another account.')
    if (code === 'over_email_send_rate_limit' || updateError.status === 429) {
      return { error: 'Too many requests. Please wait a minute and try again.' }
    }
    return { error: 'Could not start the email change. Please try again.' }
  }

  await writeAuditLog({
    actorId: user.id,
    action: 'auth.email_change_requested',
    entityType: 'user',
    entityId: user.id,
    details: { from: user.email, to: newEmail },
  })

  return { success: true, newEmail }
}

// Runs only when a person presses "Confirm" on /auth/confirm-email-change —
// never on simply opening the emailed link. With Secure email change, each
// address gets its own link: the first confirmation leaves the change
// pending, the second applies it.
export async function confirmEmailChangeAction(
  _prev: { status?: 'partial' | 'done' | 'error'; signedIn?: boolean } | null,
  formData: FormData
): Promise<{ status: 'partial' | 'done' | 'error'; signedIn?: boolean }> {
  const tokenHash = (formData.get('token_hash') as string) ?? ''
  if (!tokenHash) return { status: 'error' }

  // Verified on a throwaway client so confirming never signs this browser in
  // as that account (the link may be opened on any device, by anyone who can
  // read that inbox) — any session it returns is revoked straight away.
  const verifier = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
  const { data, error } = await verifier.auth.verifyOtp({ token_hash: tokenHash, type: 'email_change' })
  if (error) return { status: 'error' }

  // No session back = Supabase accepted this address but is still waiting
  // for the other one.
  if (!data.session || !data.user) return { status: 'partial' }

  await verifier.auth.signOut({ scope: 'local' })
  await syncProfileEmail(data.user.id, data.user.email)

  const supabase = await createClient()
  const { data: { user: current } } = await supabase.auth.getUser()
  return { status: 'done', signedIn: current?.id === data.user.id }
}

// ---------------------------------------------------------------------------
// Session cookies (sheet rows 5 and 58)
// ---------------------------------------------------------------------------
const COOKIE_BASE = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' }

// A fresh idle clock for the new sign-in (middleware.ts keeps it updated), and
// a note of which portal this browser uses, so later login redirects go there.
// `keepSignInId`: this sign-in's ID when "Keep me signed in" applies; otherwise
// any leftover cookie is removed. The cookie isn't renewed by later visits, so
// the 7 days always count from the sign-in.
async function startSessionCookies(portal: Portal, keepSignInId: string | null = null) {
  const store = await cookies()
  store.set(LAST_ACTIVE_COOKIE, String(Date.now()), { ...COOKIE_BASE, maxAge: SESSION_MAX_AGE_MS / 1000 })
  store.set(PORTAL_HINT_COOKIE, portal, { ...COOKIE_BASE, maxAge: 60 * 60 * 24 * 365 })
  if (keepSignInId) store.set(KEEP_SIGNED_IN_COOKIE, keepSignInId, { ...COOKIE_BASE, maxAge: KEEP_SIGNED_IN_MAX_AGE_MS / 1000 })
  else store.delete(KEEP_SIGNED_IN_COOKIE)
}

async function clearSessionCookies() {
  const store = await cookies()
  store.delete(LAST_ACTIVE_COOKIE)
  store.delete(KEEP_SIGNED_IN_COOKIE)
}

// Signs out and returns the login page of the user's own portal.
// 'local' = this browser only (an idle tab here mustn't end the user's
// session on another device); 'global' = every device, as Logout always did.
async function signOutToLogin(scope: 'local' | 'global'): Promise<string> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let role: string | null = null
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    role = profile?.role ?? null
  }
  const destination = await loginPath(role)
  await supabase.auth.signOut({ scope })
  await clearSessionCookies()
  return destination
}

// ---------------------------------------------------------------------------
// Logout — Story 1.4 Scenario 01. The "Log out of HMM?" confirmation is in
// the header menu (components/dashboard-client-layout.tsx).
// ---------------------------------------------------------------------------
export async function logoutAction() {
  redirect(await signOutToLogin('global'))
}

// HMM-356: best effort, so a mail problem never undoes a saved password.
async function notifyPasswordChanged(email: string | undefined, fullName: string | null | undefined) {
  if (!email) return
  const sent = await sendPasswordChangedEmail({ to: email, fullName: fullName || 'there', changedAt: new Date() }).catch(() => ({ error: 'threw' }))
  if (sent.error) console.error('[password changed email] not sent', { reason: sent.error })
}

// Sent now and then by the idle timer while the user is active. The request
// passing through middleware.ts is what refreshes the server-side idle clock.
export async function sessionHeartbeatAction() {
  return { ok: true }
}

// "Forgot current password?" / "Didn't get one?" on the Change Password and
// Set Your Password screens. The forgot-password pages only serve signed-out
// users (middleware sends signed-in users to their dashboard), and each
// portal's page only emails its own role — so sign this device out and go to
// the user's own portal's page. Gatekeepers have no web portal: login page.
export async function signOutToForgotPasswordAction() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let destination = '/login'
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    const portal = portalForRole(profile?.role)
    if (portal) destination = FORGOT_PASSWORD_PATH[portal]
  }

  // This device only — the user's other sessions are left alone.
  await supabase.auth.signOut({ scope: 'local' })
  await clearSessionCookies()
  redirect(destination)
}

// HMM-359 AC-c (HMM-124 AC-e): "Forgot current password?" while signed in
// emails a reset link to the signed-in account's OWN sign-in address (no
// email box), and the user stays signed in. Same link and checks as Forgot
// Password: the per-account/IP limit, and only Super Admins and Champions.
export async function sendOwnPasswordResetAction(): Promise<{ sent?: true; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Your session has ended. Please sign in again.' }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  const portal = portalForRole(profile?.role)
  if (!portal) return { error: 'Password reset by email isn’t available for this account.' }
  const siteUrl = configuredSiteUrl()

  if (!(await allowResetRequest({ email: user.email, ip: await trustedClientIp() }))) {
    return { error: 'Too many reset requests. Please try again in an hour.' }
  }
  // So an expired link from this request goes back to this portal's page.
  ;(await cookies()).set(RESET_PORTAL_COOKIE, portal, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: RESET_GRANT_MAX_AGE_SECONDS,
  })
  const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
    redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
  })
  if (error) {
    console.error('[sendOwnPasswordResetAction] reset email not sent', { status: error.status ?? null, code: error.code ?? null })
    return { error: 'The reset email couldn’t be sent. Please try again.' }
  }
  return { sent: true }
}

// Story 1.4 Scenario 04: timeout logout must redirect with session_expired param
// Returns instead when "Keep me signed in" still covers this sign-in: a tab
// left open from an earlier, unticked sign-in runs the old 30-minute timer and
// mustn't end the new one. That tab then picks up the current limits.
export async function sessionTimeoutLogoutAction(): Promise<{ stillSignedIn: true }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    const { signedInAt, keepSignedIn } = await currentSignIn(supabase, profile?.role)
    if (keepSignedIn && !sessionEnded(Date.now(), null, signedInAt, true)) return { stillSignedIn: true }
  }
  redirect(`${await signOutToLogin('local')}?error=session_expired`)
}
