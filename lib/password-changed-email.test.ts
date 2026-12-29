import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

// HMM-356: one "password changed" email after a reset or a change, with the
// Sri Lanka date and time, and no password or sign-in link.
describe('sendPasswordChangedEmail', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  it('names the Sri Lanka date and time and has no link', async () => {
    vi.stubEnv('SENDGRID_API_KEY', 'test-key')
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }))
    vi.stubGlobal('fetch', fetchMock)
    const { sendPasswordChangedEmail } = await import('./send-email')
    // 06:16 UTC = 11:46 am in Sri Lanka
    const res = await sendPasswordChangedEmail({ to: 'zz@example.com', fullName: 'ZZ Person', changedAt: new Date('2026-12-29T06:16:00Z') })
    expect(res.error).toBeUndefined()
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))
    const html = JSON.stringify(body)
    expect(html).toContain('Your Healing Minds Matter password was changed')
    expect(html).toContain('29 December 2026 at 11:46 am (Sri Lanka time)')
    expect(html).toContain("If this wasn't you, contact your administrator")
    expect(html).not.toMatch(/href=|https?:\/\//)
  })

  it('is sent after both a reset and a change, never before the save', () => {
    const src = readFileSync(join(process.cwd(), 'actions/auth.ts'), 'utf8')
    const calls = [...src.matchAll(/await notifyPasswordChanged\(/g)].map(m => m.index!)
    expect(calls).toHaveLength(2)
    const saves = [...src.matchAll(/await recordPasswordHash\(user\.id, (password|newPassword)\)/g)].map(m => m.index!)
    expect(saves).toHaveLength(2)
    // Each email follows its own save (refused changes return earlier).
    expect(calls[0]).toBeGreaterThan(saves[0])
    expect(calls[1]).toBeGreaterThan(saves[1])
  })
})
