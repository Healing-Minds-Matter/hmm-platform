import 'server-only'
import fs from 'fs'
import path from 'path'
import { formatOrgDate, formatOrgTime } from '@/lib/org-date'

// SendGrid Web API (not Supabase's SMTP-relayed mailer) — needed here
// specifically because Supabase's own invite/magic-link email templates
// have no way to embed this app's own content (club and Champion names, our
// own single-use links). Every other transactional email in this app
// (password-changed notifications, the reset-password link itself) still
// goes through Supabase's existing SMTP config unchanged; this is a
// separate, narrow path for the account emails below. No email here ever
// contains a password.
/** status / reason: SendGrid's HTTP status and error text, for the server log. */
export type SendResult = { error?: string; status?: number; reason?: string }

/** How long a send may take before it is given up (HMM-636). */
export const SEND_TIMEOUT_MS = 10_000

async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string
  subject: string
  html: string
  text: string
}): Promise<SendResult> {
  const apiKey = process.env.SENDGRID_API_KEY
  if (!apiKey) return { error: 'SENDGRID_API_KEY is not configured.', reason: 'SENDGRID_API_KEY is not set on this deployment' }

  // HMM-636: a send that can't reach SendGrid gives up after a time limit,
  // and a network error comes back as an error instead of being thrown.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      signal: controller.signal,
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        // Matches the SendGrid Single Sender already verified for this
        // project's Supabase SMTP config (see CLAUDE.md) — reusing the same
        // verified identity rather than a second, unverified sender.
        from: { email: 'jayani@ensiz.com', name: 'Healing Minds Matter' },
        subject,
        content: [
          { type: 'text/plain', value: text },
          { type: 'text/html', value: html },
        ],
      }),
    })
  } catch (e) {
    const timedOut = controller.signal.aborted
    const reason = timedOut ? `no reply from SendGrid within ${SEND_TIMEOUT_MS / 1000} s` : `could not reach SendGrid (${e instanceof Error ? e.name : 'error'})`
    return { error: `Email not sent: ${reason}.`, reason }
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    return { error: `SendGrid returned ${res.status}: ${body.slice(0, 500)}`, status: res.status, reason: sendGridReason(body) }
  }

  return {}
}

/**
 * SendGrid's own error text (e.g. "Maximum credits exceeded"), safe for the
 * server log: email addresses are removed, since a mail error can echo one.
 */
export function sendGridReason(body: string): string {
  let reason = body
  try {
    const parsed = JSON.parse(body) as { errors?: { message?: unknown }[] }
    const messages = (parsed.errors ?? []).map(e => (typeof e.message === 'string' ? e.message : '')).filter(Boolean)
    if (messages.length) reason = messages.join('; ')
  } catch {
    // Not JSON: keep the raw text.
  }
  return reason.replace(/[^\s"'<>(),;:]+@[^\s"'<>(),;:]+/g, '[email]').slice(0, 300)
}

// Review Finding 3: the branded Gatekeeper welcome email. Carries a
// single-use set-password link, never a password. Sent through SendGrid (not
// Supabase's mailer) because the template needs champion_name/club_name,
// which live in this app's own tables.
export async function sendGatekeeperWelcomeEmail(params: {
  to: string
  gatekeeperFirstName: string
  championName: string
  clubName: string
  setPasswordLink: string
  expiresInHours: number
}): Promise<SendResult> {
  const templatePath = path.join(process.cwd(), 'emails', 'templates', 'hmm_gatekeeper_welcome_email_v2.html')
  let template: string
  try {
    template = fs.readFileSync(templatePath, 'utf-8')
  } catch {
    return { error: 'Email template not found.', reason: 'email template file missing from the deployment' }
  }

  const values: Record<string, string> = {
    gatekeeper_first_name: params.gatekeeperFirstName,
    champion_name: params.championName,
    club_name: params.clubName,
    gatekeeper_email: params.to,
    set_password_link: params.setPasswordLink,
    expires_in_hours: String(params.expiresInHours),
    android_download_link: process.env.GATEKEEPER_ANDROID_DOWNLOAD_URL ?? '#',
    ios_download_link: process.env.GATEKEEPER_IOS_DOWNLOAD_URL ?? '#',
    current_year: String(new Date().getFullYear()),
  }

  // Links stay unescaped (escapeHtml would turn a "&" in a query string into
  // "&amp;"); every other field is escaped.
  const rawKeys = new Set(['set_password_link', 'android_download_link', 'ios_download_link'])
  const html = template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    if (!(key in values)) return `{{${key}}}`
    return rawKeys.has(key) ? values[key] : escapeHtml(values[key])
  })

  const text = `Hi ${params.gatekeeperFirstName},

${params.championName} has created your Gatekeeper account for ${params.clubName} on Healing Minds Matter.

Set your password here: ${params.setPasswordLink}
The link works once and expires in ${params.expiresInHours} hours.

Then download the HMM Gatekeeper app and sign in with ${params.to} and your new password.`

  return sendEmail({
    to: params.to,
    subject: `Your Healing Minds Matter Gatekeeper account is ready`,
    html,
    text,
  })
}

// Security Finding 3: an email change started by a Super Admin or Champion
// for someone else only applies once the new address confirms this link.
export async function sendEmailChangeConfirmation(params: {
  to: string
  fullName: string
  confirmUrl: string
  expiresInHours: number
}): Promise<SendResult> {
  const name = escapeHtml(params.fullName)
  const html = `<p>Hi ${name},</p>
<p>Your Healing Minds Matter administrator asked to change the sign-in email of your account to this address.</p>
<p><a href="${escapeHtml(params.confirmUrl)}">Confirm this email address</a></p>
<p>The link works once and expires in ${params.expiresInHours} hours. If you weren't expecting this, ignore this email — nothing will change.</p>`
  const text = `Hi ${params.fullName},

Your Healing Minds Matter administrator asked to change the sign-in email of your account to this address.

Confirm it here: ${params.confirmUrl}

The link works once and expires in ${params.expiresInHours} hours. If you weren't expecting this, ignore this email — nothing will change.`
  return sendEmail({ to: params.to, subject: 'Confirm your new Healing Minds Matter sign-in email', html, text })
}

/** Tells the current address that a change was requested, so it can't happen unnoticed. */
export async function sendEmailChangeNotice(params: { to: string; fullName: string; newEmail: string }): Promise<SendResult> {
  const html = `<p>Hi ${escapeHtml(params.fullName)},</p>
<p>A request was made to change the sign-in email of your Healing Minds Matter account to <strong>${escapeHtml(params.newEmail)}</strong>. It will only change once that address confirms.</p>
<p>If you didn't expect this, contact your Club Champion or administrator. Until then you can keep signing in with this address.</p>`
  const text = `Hi ${params.fullName},

A request was made to change the sign-in email of your Healing Minds Matter account to ${params.newEmail}. It will only change once that address confirms.

If you didn't expect this, contact your Club Champion or administrator. Until then you can keep signing in with this address.`
  return sendEmail({ to: params.to, subject: 'Your Healing Minds Matter sign-in email change request', html, text })
}

// HMM-356 (HMM-123 AC-f, HMM-124 AC-h): after a password reset or change,
// "Your Healing Minds Matter password was changed" with the date and time in
// Sri Lanka time. No password and no link that signs anyone in.
export function changedAtLabel(at: Date): string {
  return linkExpiryLabel(at)
}

export async function sendPasswordChangedEmail(params: { to: string; fullName: string; changedAt: Date }): Promise<SendResult> {
  const when = changedAtLabel(params.changedAt)
  const html = `<p>Hi ${escapeHtml(params.fullName)},</p>
<p>The password for your Healing Minds Matter account was changed on <strong>${escapeHtml(when)}</strong>.</p>
<p>If this wasn't you, contact your administrator straight away.</p>`
  const text = `Hi ${params.fullName},

The password for your Healing Minds Matter account was changed on ${when}.

If this wasn't you, contact your administrator straight away.`
  return sendEmail({ to: params.to, subject: 'Your Healing Minds Matter password was changed', html, text })
}

// Review Finding 2: a single-use link to choose the account's first password.
// No password is ever put in an email.
/** "1 January 2027 at 2:15 pm (Sri Lanka time)": when a link stops working (HMM-569). */
export function linkExpiryLabel(expiresAt: Date): string {
  const date = formatOrgDate(expiresAt, { day: 'numeric', month: 'long', year: 'numeric' }, 'en-GB')
  const time = formatOrgTime(expiresAt, { hour: 'numeric', minute: '2-digit', hour12: true }, 'en-GB').replace(/\s?([ap])\.?m\.?$/i, ' $1m').toLowerCase()
  return `${date} at ${time} (Sri Lanka time)`
}

// HMM-569 (HMM-126 AC-g): subject "Your Healing Minds Matter account is ready",
// the set-password link, when it expires (Sri Lanka time) and a link to the
// person's own login page. Never a password.
export async function sendAccountSetupEmail(params: {
  to: string
  fullName: string
  setupUrl: string
  expiresInHours: number
  /** When the link stops working; shown as a Sri Lanka date and time. */
  expiresAt?: Date
  /** The person's own login page (Champion or Super Admin). */
  loginUrl?: string
  /** Gatekeepers: where to get the app. */
  appLink?: string
}): Promise<SendResult> {
  const name = escapeHtml(params.fullName)
  const appHtml = params.appLink
    ? `<p>Then sign in to the Healing Minds Matter app with this email address and your new password. <a href="${escapeHtml(params.appLink)}">Get the app</a></p>`
    : params.loginUrl
      ? `<p>Then sign in at <a href="${escapeHtml(params.loginUrl)}">${escapeHtml(params.loginUrl)}</a> with this email address and your new password.</p>`
      : '<p>Then sign in with this email address and your new password.</p>'
  const appText = params.appLink
    ? `Then sign in to the Healing Minds Matter app with this email address and your new password. Get the app: ${params.appLink}`
    : params.loginUrl
      ? `Then sign in at ${params.loginUrl} with this email address and your new password.`
      : 'Then sign in with this email address and your new password.'
  const expiry = params.expiresAt
    ? `expires on ${linkExpiryLabel(params.expiresAt)}`
    : `expires in ${params.expiresInHours} hours`
  const html = `<p>Hi ${name},</p>
<p>Your Healing Minds Matter account is ready. Choose your password here:</p>
<p><a href="${escapeHtml(params.setupUrl)}">Set your password</a></p>
${appHtml}
<p>The link works once and ${escapeHtml(expiry)}. If it has expired, use “Forgot password?” on the sign-in screen to get a new link. If you weren't expecting this, you can ignore this email.</p>`
  const text = `Hi ${params.fullName},

Your Healing Minds Matter account is ready. Choose your password here: ${params.setupUrl}

${appText}

The link works once and ${expiry}. If it has expired, use “Forgot password?” on the sign-in screen to get a new link. If you weren't expecting this, you can ignore this email.`
  return sendEmail({ to: params.to, subject: 'Your Healing Minds Matter account is ready', html, text })
}

// Fix B: an account that had signed in with a temporary password has had it
// replaced by a random one nobody knows. A Supabase reset link sent from a
// script can't work (its PKCE check is tied to whoever asked for it), so this
// tells the person to use Forgot password themselves. No link, no password.
export async function sendTemporaryPasswordResetNotice(params: {
  to: string
  fullName: string
  role: string
}): Promise<SendResult> {
  const where = params.role === 'gatekeeper'
    ? 'Open the Healing Minds Matter Gatekeeper app, tap “Forgot password?” on the sign-in screen'
    : 'Go to the Healing Minds Matter sign-in page, click “Forgot password?”'
  const html = `<p>Hi ${escapeHtml(params.fullName)},</p>
<p>For your security, we have reset the password of your Healing Minds Matter account (${escapeHtml(params.to)}). Your old password no longer works, and you have been signed out everywhere.</p>
<p>To choose a new password: ${where} and enter this email address. We'll email you a link to set your new password.</p>
<p>If you have any questions, contact your Club Champion or administrator.</p>`
  const text = `Hi ${params.fullName},

For your security, we have reset the password of your Healing Minds Matter account (${params.to}). Your old password no longer works, and you have been signed out everywhere.

To choose a new password: ${where} and enter this email address. We'll email you a link to set your new password.

If you have any questions, contact your Club Champion or administrator.`
  return sendEmail({ to: params.to, subject: 'Your Healing Minds Matter password has been reset', html, text })
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
