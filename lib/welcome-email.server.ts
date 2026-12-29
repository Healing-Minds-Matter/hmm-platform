import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { issueAccountSetupInvite } from '@/lib/account-setup.server'
import { siteUrl as configuredSiteUrl } from '@/lib/site-url.server'

// HMM-636: creating a Champion or Gatekeeper with a welcome email must be all
// or nothing. If the email can't go out, the new account is removed again so
// a retry with the same address works.

export const WELCOME_EMAIL_FAILED = 'We couldn’t send the welcome email. Nothing was saved. Please try again.'
export const SITE_URL_NOT_SET =
  'This site’s web address isn’t set up (NEXT_PUBLIC_SITE_URL), so welcome emails can’t be sent from it. Nothing was saved.'

/** The site address for the welcome link, checked before any account is created. */
export function welcomeEmailSiteUrl(): { siteUrl: string } | { error: string } {
  try {
    return { siteUrl: configuredSiteUrl() }
  } catch {
    return { error: SITE_URL_NOT_SET }
  }
}

/** Removes an account created moments ago (profile, then sign-in account). Uses the service-role key. */
export async function removeNewAccount(userId: string): Promise<void> {
  const admin = createAdminClient()
  try {
    const { error: profileError } = await admin.from('profiles').delete().eq('id', userId)
    if (profileError) console.error('[removeNewAccount] profile delete failed:', profileError.code ?? 'unknown')
    const { error: authError } = await admin.auth.admin.deleteUser(userId)
    if (authError) console.error('[removeNewAccount] auth user delete failed:', authError.message ?? 'unknown')
  } catch (e) {
    console.error('[removeNewAccount] failed:', e instanceof Error ? e.message : 'unknown')
  }
}

/**
 * Sends the welcome (set-password) email for an account just created. If it
 * can't be sent, for any reason, the account is removed again.
 */
export async function sendWelcomeOrRemove(params: {
  userId: string
  requestedBy: string
  siteUrl: string
}): Promise<{ ok: true } | { error: string }> {
  let sent: { ok: true } | { error: string }
  try {
    sent = await issueAccountSetupInvite(params)
  } catch (e) {
    console.error('[sendWelcomeOrRemove] invite failed:', e instanceof Error ? e.message : 'unknown')
    sent = { error: 'failed' }
  }
  if ('error' in sent) {
    await removeNewAccount(params.userId)
    return { error: WELCOME_EMAIL_FAILED }
  }
  return { ok: true }
}
