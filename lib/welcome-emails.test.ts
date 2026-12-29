// HMM-569 (HMM-126 AC-g): the Champion account email. HMM-568: the Gatekeeper
// welcome email doesn't single out QPR.
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { linkExpiryLabel } from '@/lib/send-email'

async function sendSetup(extra: Record<string, unknown>) {
  const fetchMock = vi.fn(async () => new Response(null, { status: 202 }))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('SENDGRID_API_KEY', 'test-key')
  const { sendAccountSetupEmail } = await import('@/lib/send-email')
  await sendAccountSetupEmail({ to: 'zz@example.com', fullName: 'ZZ Champion', setupUrl: 'https://site.test/auth/set-up-account?token=abc', expiresInHours: 72, ...extra })
  const body = JSON.parse(String(((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).body))
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  return { subject: body.subject as string, text: body.content[0].value as string, html: body.content[1].value as string }
}

describe('linkExpiryLabel', () => {
  it('shows the date and time in Sri Lanka time (UTC+05:30)', () => {
    expect(linkExpiryLabel(new Date('2027-01-01T08:45:00Z'))).toBe('1 January 2027 at 2:15 pm (Sri Lanka time)')
    expect(linkExpiryLabel(new Date('2027-01-01T20:00:00Z'))).toBe('2 January 2027 at 1:30 am (Sri Lanka time)')
  })
})

describe('Champion account email (HMM-569)', () => {
  it('subject, set-password link, expiry date/time and the Champion login link; no password', async () => {
    const m = await sendSetup({ expiresAt: new Date('2027-01-01T08:45:00Z'), loginUrl: 'https://site.test/champion/login' })
    expect(m.subject).toBe('Your Healing Minds Matter account is ready')
    expect(m.text).toContain('https://site.test/auth/set-up-account?token=abc')
    expect(m.text).toContain('expires on 1 January 2027 at 2:15 pm (Sri Lanka time)')
    expect(m.text).toContain('Then sign in at https://site.test/champion/login')
    expect(m.html).toContain('href="https://site.test/champion/login"')
    expect(`${m.text} ${m.html}`).not.toMatch(/temporary password|password:/i)
  })

  it('the invite passes the expiry and the right login page by role', () => {
    const src = readFileSync('lib/account-setup.server.ts', 'utf8')
    expect(src).toContain("loginUrl: `${siteUrl}${profile.role === 'champion' ? '/champion/login' : '/login'}`")
    expect(src).toMatch(/expiresInHours: ACCOUNT_SETUP_TTL_HOURS,\s+expiresAt,/)
  })
})

describe('Gatekeeper welcome email (HMM-568)', () => {
  it('has a general heading, not "QPR-Certified"', () => {
    const html = readFileSync('emails/templates/hmm_gatekeeper_welcome_email_v2.html', 'utf8')
    expect(html).not.toMatch(/qpr/i)
    expect(html).toContain('Welcome to<br/>Healing Minds Matter.')
  })
})
