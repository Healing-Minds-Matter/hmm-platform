// HMM-547: the forgot-password pages say which accounts they email and where a
// reset link works, with the same words for every email address.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const page = vi.hoisted(() => ({ query: '', state: null as { sent?: boolean; error?: string } | null }))
vi.mock('react', async original => ({ ...(await original<typeof import('react')>()), useActionState: () => [page.state, () => {}, false] }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(page.query) }))
vi.mock('@/actions/auth', () => ({ forgotPasswordAction: vi.fn() }))

import { ForgotPasswordForm } from '@/app/(auth)/forgot-password/forgot-password-form'

beforeEach(() => { page.query = ''; page.state = null })

describe.each([
  ['champion', 'Champion', 'Super Admin', '/forgot-password'],
  ['super_admin', 'Super Admin', 'Champion', '/champion/forgot-password'],
] as const)('%s', (portal, own, other, otherPath) => {
  const html = () => renderToStaticMarkup(h(ForgotPasswordForm, { portal }))

  it('after sending: names its own accounts and points to the other portal', () => {
    page.state = { sent: true }
    const out = html()
    expect(out).toContain(`If this email belongs to a ${own} account, we’ve sent a reset link.`)
    expect(out).toContain('open the link in this browser')
    expect(out).toContain(`${other}? <a`)
    expect(out).toMatch(new RegExp(`href="${otherPath}"[^>]*>Use the ${other} page</a>`))
  })

  it('link opened in another browser → says why', () => {
    page.query = 'error=link_expired&reason=other_browser'
    expect(html()).toContain('only in the browser where you asked for them')
    expect(html()).not.toContain('has expired')
  })

  it('expired or used link → the usual message', () => {
    page.query = 'error=link_expired'
    expect(html()).toContain('Your reset link has expired or has already been used.')
  })

  it.each(['', 'reason=other_browser', 'error=other'])('address "%s" → no message', query => {
    page.query = query
    expect(html()).not.toContain('role="alert"')
  })
})
