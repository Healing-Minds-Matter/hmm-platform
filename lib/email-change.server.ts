import 'server-only'
import crypto from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { writeAuditLog } from '@/lib/audit'
import { siteUrl as configuredSiteUrl } from '@/lib/site-url.server'
import { linkExpiryLabel, sendEmailChangeConfirmation, sendEmailChangeNotice } from '@/lib/send-email'
import { cancelAccountSetupInvites, hasSignedIn, issueAccountSetupInvite, revokeUserSessions } from '@/lib/account-setup.server'

// Security Finding 3: a Super Admin or Champion changing SOMEONE ELSE's
// sign-in email. Nothing changes until the new address confirms a one-time
// link; the current address is told a change was requested.
//
// Only call these after the caller's role and scope have been checked (they
// use the service-role key). Only the SHA-256 hash of the token is stored.

export const EMAIL_CHANGE_TTL_HOURS = 24
export const EMAIL_CHANGE_CONFIRM_PATH = '/auth/confirm-account-email'

export function hashEmailChangeToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

/** Is this email already someone else's sign-in? */
async function emailTaken(admin: ReturnType<typeof createAdminClient>, email: string, excludeUserId: string): Promise<boolean> {
  const { data } = await admin.from('profiles').select('id').eq('email', email).neq('id', excludeUserId).limit(1)
  return !!data?.length
}

/** For a form to check before saving anything. */
export async function isEmailAvailable(email: string, excludeUserId: string): Promise<boolean> {
  return !(await emailTaken(createAdminClient(), email.trim().toLowerCase(), excludeUserId))
}

export type PendingEmailChange = { email: string; expires: string }

/**
 * HMM-571: the email change still waiting for its confirmation link, if any,
 * so the Edit form and details page can say so. Only call after the caller's
 * role and scope have been checked (service-role key).
 */
export async function pendingEmailChange(userId: string): Promise<PendingEmailChange | null> {
  const { data } = await createAdminClient().from('email_change_requests')
    .select('new_email, expires_at')
    .eq('user_id', userId).is('confirmed_at', null).is('cancelled_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  return data ? { email: data.new_email, expires: linkExpiryLabel(new Date(data.expires_at)) } : null
}

export async function requestAccountEmailChange(params: {
  userId: string
  currentEmail: string
  newEmail: string
  fullName: string
  requestedBy: string
  siteUrl?: string
}): Promise<{ ok: true } | { error: string; field?: 'email' }> {
  // Checked first, so a missing site address stops before anything changes.
  const siteUrl = params.siteUrl ?? configuredSiteUrl()
  const admin = createAdminClient()
  const newEmail = params.newEmail.trim().toLowerCase()
  if (await emailTaken(admin, newEmail, params.userId)) {
    return { error: 'That email is already used by another account.', field: 'email' }
  }

  const token = crypto.randomBytes(32).toString('base64url')
  const now = new Date()

  // Only the latest request counts.
  await admin.from('email_change_requests')
    .update({ cancelled_at: now.toISOString() })
    .eq('user_id', params.userId).is('confirmed_at', null).is('cancelled_at', null)

  const tokenHash = hashEmailChangeToken(token)
  const { error } = await admin.from('email_change_requests').insert({
    user_id: params.userId,
    new_email: newEmail,
    token_hash: tokenHash,
    requested_by: params.requestedBy,
    expires_at: new Date(now.getTime() + EMAIL_CHANGE_TTL_HOURS * 3600_000).toISOString(),
  })
  if (error) return { error: 'Could not start the email change. Please try again.' }

  const sent = await sendEmailChangeConfirmation({
    to: newEmail,
    fullName: params.fullName,
    confirmUrl: `${siteUrl}${EMAIL_CHANGE_CONFIRM_PATH}?token=${encodeURIComponent(token)}`,
    expiresInHours: EMAIL_CHANGE_TTL_HOURS,
  })
  if (sent.error) {
    console.error('[requestAccountEmailChange] confirmation email failed') // the mail error can contain the address
    // HMM-571: nobody got the link, so the request must not show as waiting.
    await admin.from('email_change_requests').update({ cancelled_at: new Date().toISOString() }).eq('token_hash', tokenHash)
    return { error: 'The confirmation email couldn’t be sent, so the email was not changed. Please try again.' }
  }
  // Best effort: the change still needs the new address to confirm.
  const notice = await sendEmailChangeNotice({ to: params.currentEmail, fullName: params.fullName, newEmail })
  if (notice.error) console.error('[requestAccountEmailChange] notice to current address failed') // the mail error can contain the address

  await writeAuditLog({
    actorId: params.requestedBy,
    action: 'profile.email_change_requested',
    entityType: 'profile',
    entityId: params.userId,
    details: { from: params.currentEmail, to: newEmail },
  })
  return { ok: true }
}

export type ConfirmEmailChangeResult = 'done' | 'invalid' | 'taken' | 'not_allowed' | 'error'

/** Applies a pending change if the token is valid, unused, unexpired and the latest one. */
export async function confirmAccountEmailChange(token: string): Promise<ConfirmEmailChangeResult> {
  if (!token || token.length > 200) return 'invalid'
  const admin = createAdminClient()
  const { data: req } = await admin
    .from('email_change_requests')
    .select('id, user_id, new_email, requested_by, expires_at, confirmed_at, cancelled_at')
    .eq('token_hash', hashEmailChangeToken(token))
    .maybeSingle()
  if (!req || req.confirmed_at || req.cancelled_at || new Date(req.expires_at).getTime() <= Date.now()) return 'invalid'

  // 1. Every check first. Nothing is marked used yet, so a failed check leaves
  // the link working (Release Readiness M2). Review Finding 2: the requester
  // must still be allowed. Release Readiness row G: only a Super Admin may
  // change someone's email; the database refuses anyone else when the link is
  // claimed below (42501 → not_allowed).
  if (!req.requested_by) return 'not_allowed'
  const { data: allowed, error: allowedError } = await admin.rpc('can_manage_account_sign_in', { p_actor: req.requested_by, p_target: req.user_id })
  if (allowedError) {
    console.error('[confirmAccountEmailChange] permission check failed:', allowedError.code ?? 'unknown')
    return 'error'
  }
  if (allowed !== true) return 'not_allowed'
  if (await emailTaken(admin, req.new_email, req.user_id)) return 'taken'

  const { data: profile } = await admin.from('profiles').select('email').eq('id', req.user_id).maybeSingle()
  const { data: authUser } = await admin.auth.admin.getUserById(req.user_id)
  const previousEmail = authUser?.user?.email ?? profile?.email ?? null

  // 2. Claim the link so it can only ever be used once (two clicks at the same
  // moment can't both get through). The database checks permission again.
  const { data: claimed, error: claimError } = await admin
    .from('email_change_requests')
    .update({ confirmed_at: new Date().toISOString() })
    .eq('id', req.id).is('confirmed_at', null).is('cancelled_at', null)
    .select('id')
  if (claimError?.code === '42501') return 'not_allowed'
  if (claimError) {
    console.error('[confirmAccountEmailChange] claim failed:', claimError.code ?? 'unknown')
    return 'error'
  }
  if (!claimed?.length) return 'invalid'

  // If a write below fails, hand the link back so it can be used again.
  const releaseLink = async () => {
    const { error } = await admin.from('email_change_requests').update({ confirmed_at: null }).eq('id', req.id)
    if (error) console.error('[confirmAccountEmailChange] could not release the link:', error.code ?? 'unknown')
  }

  // 3. The sign-in email and the profile email change together, or not at all.
  const { error: authError } = await admin.auth.admin.updateUserById(req.user_id, { email: req.new_email, email_confirm: true })
  if (authError) {
    console.error('[confirmAccountEmailChange] auth update failed:', authError.code ?? authError.status ?? 'unknown')
    await releaseLink()
    return authError.message.toLowerCase().includes('already') ? 'taken' : 'error'
  }
  const { error: profileError } = await admin.from('profiles').update({ email: req.new_email }).eq('id', req.user_id)
  if (profileError) {
    console.error('[confirmAccountEmailChange] profile update failed:', profileError.code ?? 'unknown')
    // Put the sign-in email back so it matches the profile again.
    const { error: undoError } = previousEmail
      ? await admin.auth.admin.updateUserById(req.user_id, { email: previousEmail, email_confirm: true })
      : { error: { code: 'no_previous_email' } as { code?: string } }
    if (undoError) {
      // Can't put it back: keep the link used (the sign-in email did change) and flag it loudly.
      console.error('[confirmAccountEmailChange] SIGN-IN AND PROFILE EMAIL DIFFER, fix by hand. user:', req.user_id, 'undo:', undoError.code ?? 'unknown')
      return 'error'
    }
    await releaseLink()
    return 'error'
  }

  // Review Finding 2: a new sign-in email ends every existing session, and
  // set-password links sent to the old address stop working.
  const sessionsRevoked = await revokeUserSessions(req.user_id)
  await cancelAccountSetupInvites(req.user_id)

  await writeAuditLog({
    actorId: req.requested_by ?? undefined,
    action: 'profile.email_changed',
    entityType: 'profile',
    entityId: req.user_id,
    details: { from: profile?.email ?? null, to: req.new_email, confirmed_by: 'new address link', sessions_revoked: sessionsRevoked },
  })

  // A typo fixed before first sign-in: the corrected address gets a fresh
  // set-password link (the old one went to the wrong address).
  if (req.requested_by && !(await hasSignedIn(req.user_id).catch(() => true))) {
    const invited = await issueAccountSetupInvite({ userId: req.user_id, requestedBy: req.requested_by })
    if ('error' in invited) console.error('[confirmAccountEmailChange] set-password link not sent')
  }
  return 'done'
}
