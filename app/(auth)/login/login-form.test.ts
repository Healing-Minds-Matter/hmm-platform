// HMM-462: the sign-in heading (Super Admin and Champion share this form)
// reads "Login". A preview-only change on 18 Nov 2026 had made it "Loginnnnnnn".
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = readFileSync(join(process.cwd(), 'app/(auth)/login/login-form.tsx'), 'utf8')

describe('Sign-in page heading', () => {
  it('reads "Login"', () => {
    const heading = src.match(/<h1[^>]*>\s*([^<]+?)\s*<\/h1>/)
    expect(heading?.[1]).toBe('Login')
  })
})
