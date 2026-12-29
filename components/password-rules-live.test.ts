import { readFileSync } from 'fs'
import { join } from 'path'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PasswordRulesLive } from './password-rules-live'

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')
const RULES = [{ label: 'At least 12 characters', ok: true }, { label: 'A number', ok: false }]

describe('HMM-359 AC-a: checklist changes are announced', () => {
  it('is a polite, atomic live region', () => {
    const html = renderToStaticMarkup(h(PasswordRulesLive, { password: 'abc', rules: RULES }))
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain('aria-atomic="true"')
    expect(html).toContain('1 of 2 password requirements met. Still needed: A number.')
  })
  it('says when every rule is met, and nothing while empty', () => {
    expect(renderToStaticMarkup(h(PasswordRulesLive, { password: 'x', rules: RULES.map(r => ({ ...r, ok: true })) }))).toContain('All 2 password requirements met.')
    expect(renderToStaticMarkup(h(PasswordRulesLive, { password: '', rules: RULES }))).not.toMatch(/requirements/)
  })
  it.each([
    'app/(dashboard)/super-admin/profile/change-password-sheet.tsx',
    'app/(dashboard)/champion/profile/change-password-sheet.tsx',
    'app/(auth)/reset-password/reset-password-form.tsx',
  ])('%s uses it', f => {
    expect(read(f)).toMatch(/<PasswordRulesLive password=/)
  })
})

describe('HMM-359 AC-c: "Forgot current password?" keeps you signed in', () => {
  it.each([
    'app/(dashboard)/super-admin/profile/change-password-sheet.tsx',
    'app/(dashboard)/champion/profile/change-password-sheet.tsx',
  ])('%s emails the own address instead of signing out', f => {
    const src = read(f)
    expect(src).toContain('sendOwnPasswordResetAction')
    expect(src).not.toContain('signOutToForgotPasswordAction')
    expect(src).toContain('We’ve sent a reset link to your email.')
  })
  it('the action uses the signed-in account, the rate limit, and no email field', () => {
    const src = read('actions/auth.ts')
    const fn = src.slice(src.indexOf('export async function sendOwnPasswordResetAction'))
    const body = fn.slice(0, fn.search(/\r?\n}\r?\n/))
    expect(body).toMatch(/resetPasswordForEmail\(user\.email/)
    expect(body).toContain('allowResetRequest')
    expect(body).not.toContain('formData')
    expect(body).not.toMatch(/signOut/)
  })
})
