// HMM-462: the sign-in heading (Super Admin and Champion share this form)
// reads "Login". A preview-only change on 18 Nov 2026 had made it "Loginnnnnnn".
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))
vi.mock('@/actions/auth', () => ({ loginAction: vi.fn() }))

import { LoginForm } from './login-form'

const src = readFileSync(join(process.cwd(), 'app/(auth)/login/login-form.tsx'), 'utf8')

describe('Sign-in page heading', () => {
  it('reads "Login"', () => {
    const heading = src.match(/<h1[^>]*>\s*([^<]+?)\s*<\/h1>/)
    expect(heading?.[1]).toBe('Login')
  })
})

// HMM-500: the box only works for Champions (HMM-494), so only they see it.
describe('"Keep me signed in" box', () => {
  const html = (portal: 'super_admin' | 'champion') => renderToStaticMarkup(createElement(LoginForm, { portal }))

  it('is on the Champion form', () => {
    expect(html('champion')).toContain('name="keep_signed_in"')
    expect(html('champion')).toContain('Keep me signed in')
  })

  it('is not on the Super Admin form', () => {
    expect(html('super_admin')).not.toContain('keep_signed_in')
    expect(html('super_admin')).not.toContain('Keep me signed in')
  })

  it.each(['super_admin', 'champion'] as const)('%s: "Forgot password?" is still there', portal => {
    expect(html(portal)).toContain('Forgot password?')
  })
})
