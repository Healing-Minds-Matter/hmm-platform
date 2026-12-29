import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

// HMM-358 AC-b (HMM-123 AC-h): a signed-in browser without a reset-email link
// can't set a password on /reset-password, and is told to use Change password.
const page = readFileSync(join(process.cwd(), 'app/reset-password/page.tsx'), 'utf8')

describe('HMM-358: /reset-password while signed in', () => {
  it('shows the form only with a reset grant from the email link', () => {
    const noGrant = page.indexOf('if (!(await hasResetGrant()))')
    const form = page.indexOf('<ResetPasswordForm')
    expect(noGrant).toBeGreaterThan(-1)
    expect(form).toBeGreaterThan(noGrant)
    // The no-grant branch returns before the form.
    expect(page.slice(noGrant, form)).toMatch(/return \(/)
  })

  it('points Super Admins and Champions to their own Change password page', () => {
    expect(page).toMatch(/super_admin: '\/super-admin\/profile\/change-password'/)
    expect(page).toMatch(/champion: '\/champion\/profile\/change-password'/)
    expect(page).toMatch(/href=\{CHANGE_PASSWORD_PATH\[signedInPortal\]\}/)
    expect(page).toMatch(/use Change password in My Profile/)
  })

  it('anyone else (signed out, or a Gatekeeper) is sent to request a new link', () => {
    expect(page).toMatch(/if \(!user\) redirect\(await requestNewLinkPath\(\)\)/)
    expect(page).toMatch(/if \(!signedInPortal \|\| \(await cameFromResetLink\(\)\)\) redirect\(await requestNewLinkPath\(\)\)/)
  })
})
