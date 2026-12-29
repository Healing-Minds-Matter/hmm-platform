import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

// HMM-571 (HMM-149, HMM-163): until a sign-in email change is confirmed, the
// Super Admin's Edit form and the person's details page say so.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const SA = 'app/(dashboard)/super-admin'

describe('HMM-571: pending email change is shown', () => {
  it('reads the latest unconfirmed, uncancelled, unexpired request', () => {
    const s = read('lib/email-change.server.ts')
    const fn = s.slice(s.indexOf('export async function pendingEmailChange'))
    const body = fn.slice(0, fn.indexOf('\n}\n'))
    expect(body).toMatch(/from\('email_change_requests'\)/)
    expect(body).toMatch(/\.is\('confirmed_at', null\)\.is\('cancelled_at', null\)/)
    expect(body).toMatch(/\.gt\('expires_at'/)
    expect(body).toMatch(/order\('created_at', \{ ascending: false \}\)\.limit\(1\)/)
  })

  it.each([
    `${SA}/champions/[id]/edit/page.tsx`,
    `${SA}/champions/@modal/(.)[id]/edit/page.tsx`,
    `${SA}/gatekeepers/[id]/edit/page.tsx`,
    `${SA}/gatekeepers/@modal/(.)[id]/edit/page.tsx`,
  ])('%s passes the pending change to the form', p => {
    const s = read(p)
    expect(s).toMatch(/pendingEmailChange\((champion|gatekeeper)\.id\)/)
    expect(s).toMatch(/pendingEmail=\{pendingEmail\}/)
  })

  it.each([
    `${SA}/champions/[id]/edit/champion-edit-form.tsx`,
    `${SA}/gatekeepers/[id]/edit/gatekeeper-edit-form.tsx`,
    `${SA}/champions/[id]/page.tsx`,
    `${SA}/gatekeepers/[id]/page.tsx`,
  ])('%s shows the note', p => {
    expect(read(p)).toMatch(/\{pendingEmail && (!state\?\.emailPending && )?<PendingEmailNote email=\{pendingEmail\.email\} expires=\{pendingEmail\.expires\} \/>\}/)
  })

  it('a request whose confirmation email failed is cancelled, so it never shows as waiting', () => {
    const s = read('lib/email-change.server.ts')
    const failed = s.slice(s.indexOf('if (sent.error) {'))
    expect(failed.slice(0, failed.indexOf('return {'))).toMatch(/update\(\{ cancelled_at: [^}]+\}\)\.eq\('token_hash', tokenHash\)/)
  })

  it('the note is announced and keeps long addresses inside the panel', () => {
    const s = read('components/email-pending-notice.tsx')
    const note = s.slice(s.indexOf('export function PendingEmailNote'))
    expect(note).toMatch(/role="status"/)
    expect(note).toMatch(/break-all/)
    expect(note).toMatch(/Waiting for confirmation/)
  })
})
