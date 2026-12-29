// The Champion design of the sign-in pages: its colours match the prototype and
// stay readable, the right pages wear it, and Super Admin pages never do.
import { createElement as h } from 'react'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('error=session_expired') }))
vi.mock('@/actions/auth', () => ({ loginAction: vi.fn(), forgotPasswordAction: vi.fn(), resetPasswordAction: vi.fn() }))

import { ForgotPasswordForm } from '@/app/(auth)/forgot-password/forgot-password-form'
import { LoginForm } from '@/app/(auth)/login/login-form'
import { ResetPasswordForm } from '@/app/(auth)/reset-password/reset-password-form'
import { lookForPortal } from './auth-look'
import { AuthShell } from './auth-shell'
import champion from './champion-auth.module.css'

const read = (path: string) => readFileSync(path, 'utf8')
const css = read('components/auth/champion-auth.module.css')
const prototype = read('Design/champion-portal-v2/pages/sign-in.html')

const clean = (v: string) => v.toLowerCase().replace(/\s+/g, '').replace(/(^|[(,])0\./g, '$1.')

/** Every `--name: value` inside blocks whose selector matches; later ones win, as in CSS. */
function tokens(source: string, selector: RegExp): Map<string, string> {
  const found = new Map<string, string>()
  for (const [, sel, body] of source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selector.test(sel.trim())) continue
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) found.set(name, clean(value))
  }
  return found
}
const layered = (source: string, light: RegExp, dark: RegExp) => ({
  light: tokens(source, light),
  dark: new Map([...tokens(source, light), ...tokens(source, dark)]),
})
const ours = layered(css, /^\.frame$/, /^:global\(:root\.hmm-dark\) \.frame$/)
const theirs = layered(prototype, /(^|>)\s*:root$/, /(^|>)\s*html\.dark$/)

// Prototype name → ours.
const NAMES: Record<string, string> = {
  bg: '--hmm-page', frame: '--hmm-surface', hover: '--hmm-subtle', border: '--hmm-line', 'border-s': '--hmm-line-strong',
  text: '--hmm-ink', 'text-2': '--hmm-ink-2', muted: '--hmm-muted', ph: '--hmm-placeholder', amber: '--hmm-amber', 'amber-2': '--au-amber-2',
  'amber-ink': '--hmm-amber-ink', teal: '--hmm-link', err: '--hmm-err', 'err-soft': '--hmm-err-soft', focus: '--hmm-focus',
  panel: '--au-panel', surface: '--au-field', line: '--au-field-line', 'video-bg': '--au-video', dot: '--au-dot',
}

type Rgb = [number, number, number]
function colour(theme: 'light' | 'dark', name: string, under: Rgb = [0, 0, 0]): Rgb {
  const value = ours[theme].get(name)
  const alias = value?.match(/^var\((--[\w-]+)\)$/)?.[1]
  if (alias) return colour(theme, alias, under)
  if (!value) throw new Error(`no ${name} in ${theme}`)
  if (value.startsWith('#')) return [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)) as Rgb
  const [r, g, b, a] = value.match(/[\d.]+/g)!.map(Number)
  return [r, g, b].map((v, i) => v * a + under[i] * (1 - a)) as Rgb
}
function contrast(a: Rgb, b: Rgb): number {
  const lum = (c: Rgb) => {
    const [r, g, b2] = c.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each(['light', 'dark'] as const)('%s', theme => {
  it.each(Object.entries(NAMES))('--%s matches the prototype', (proto, name) => {
    expect(theirs[theme].get(`--${proto}`), `prototype has no --${proto}`).toBeTruthy()
    expect(ours[theme].get(name)).toBe(theirs[theme].get(`--${proto}`))
  })

  const panel = colour(theme, '--au-panel')
  it.each(['--hmm-ink', '--hmm-ink-2', '--hmm-muted', '--hmm-link', '--hmm-err', '--hmm-amber-ink'])('%s is readable on the form side', name => {
    expect(contrast(colour(theme, name), panel)).toBeGreaterThanOrEqual(4.5)
  })
  it.each([
    ['--hmm-err', '--hmm-err-soft'], ['--hmm-ok', '--hmm-ok-soft'], ['--hmm-ink-2', '--hmm-subtle'],
    ['--hmm-placeholder', '--au-field'], ['--au-placeholder-err', '--hmm-err-soft'],
  ])('%s is readable on %s', (text, background) => {
    expect(contrast(colour(theme, text), colour(theme, background, panel))).toBeGreaterThanOrEqual(4.5)
  })
})

it('every Champion colour is set on the frame only', () => {
  for (const [, selector] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*--hmm-[\w-]+\s*:[^{}]*\}/g)) {
    expect(selector.trim()).toMatch(/^(:global\(:root\.hmm-dark\) )?\.frame$/)
  }
})

describe('who sees which design', () => {
  const names = ['frame', 'shell', 'panel', 'brand', 'input', 'button', 'tick'].map(key => champion[key])
  const usesChampion = (html: string) => names.some(name => html.split(/["\s]/).includes(name))

  it('finds the class names to look for', () => {
    for (const name of names) expect(name).toMatch(/\w{3,}/)
    expect(new Set(names).size).toBe(names.length)
  })

  const screens = (portal: 'super_admin' | 'champion') => {
    const look = lookForPortal(portal)
    return [
      h(LoginForm, { portal }),
      h(ForgotPasswordForm, { portal }),
      h(ResetPasswordForm, { look, email: 'zz@example.com' }),
      h(AuthShell, { look, initialTheme: 'dark', supportEmail: null, children: 'x' }),
    ].map(el => renderToStaticMarkup(el))
  }

  it('Champions get the Champion design', () => {
    for (const html of screens('champion')) expect(usesChampion(html)).toBe(true)
  })
  it('Super Admins never do', () => {
    for (const html of screens('super_admin')) expect(usesChampion(html)).toBe(false)
  })
  it('a page that says nothing keeps the Super Admin design', () => {
    expect(usesChampion(renderToStaticMarkup(h(AuthShell, { initialTheme: 'dark', supportEmail: null, children: 'x' })))).toBe(false)
    expect(read('app/(auth)/layout.tsx')).toContain('<AuthFrame>')
    expect(read('app/auth/confirm-email-change/page.tsx')).toContain('<AuthFrame>')
  })
  it('the reset page follows the account’s own portal', () => {
    expect(read('app/reset-password/page.tsx')).toContain('const look = lookForPortal(portal)')
  })
})

it('both designs show the same messages', () => {
  const words = (portal: 'super_admin' | 'champion') => renderToStaticMarkup(h(LoginForm, { portal }))
  for (const portal of ['super_admin', 'champion'] as const) {
    expect(words(portal)).toContain('Your session expired due to inactivity. Please sign in again.')
    expect(words(portal)).toContain('>Login</h1>')
  }
})

it('the first-password page takes the 72 hours from the real link lifetime', () => {
  expect(read('app/auth/set-up-account/page.tsx')).toContain('{ hours: ACCOUNT_SETUP_TTL_HOURS }')
})
