// Sign-in pages redesign (HMM-319): the look changed, the behaviour must not.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GREETINGS, PANEL_MESSAGE, isPaused, panelVideo, portalChip } from './auth-copy'

const read = (path: string) => readFileSync(path, 'utf8')

describe('helpers', () => {
  it('names the portal in the chip', () => {
    expect(portalChip('super_admin')).toBe('Super Admin portal')
    expect(portalChip('champion')).toBe('Champion portal')
  })

  it('greets in Sinhala and Tamil, each marked with its language', () => {
    expect(GREETINGS.map(g => g.lang)).toEqual(['si', 'ta'])
    expect(PANEL_MESSAGE).toContain('One conversation')
  })

  it('follows "reduce motion" until the visitor presses Pause or Play', () => {
    expect(isPaused(null, false)).toBe(false)
    expect(isPaused(null, true)).toBe(true)
    expect(isPaused(false, true)).toBe(false)
    expect(isPaused(true, false)).toBe(true)
  })
})

describe('panel video', () => {
  it.each(['dark', 'light'] as const)('%s: exists, is small, and a signed-out visitor may load it', theme => {
    const url = panelVideo(theme)
    const file = `public${url}`
    expect(existsSync(file), file).toBe(true)
    expect(statSync(file).size).toBeLessThan(300 * 1024)
    // middleware.ts redirects other signed-out .mp4 requests to the login page.
    const publicPrefixes = [...(read('middleware.ts').match(/PUBLIC_PREFIXES = \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(m => m[1])
    expect(publicPrefixes.some(p => url.startsWith(p))).toBe(true)
  })
})

describe('each page still calls the same server action and sends the same fields', () => {
  it.each([
    ['app/(auth)/login/login-form.tsx', "import { loginAction } from '@/actions/auth'", 'useActionState(loginAction, null)', ['portal', 'email', 'password', 'keep_signed_in']],
    ['app/(auth)/forgot-password/forgot-password-form.tsx', "import { forgotPasswordAction } from '@/actions/auth'", 'useActionState(forgotPasswordAction, null)', ['portal', 'email']],
    ['app/(auth)/reset-password/reset-password-form.tsx', "import { resetPasswordAction } from '@/actions/auth'", 'action = resetPasswordAction', ['token', 'password', 'confirm']],
    ['app/(auth)/mfa/mfa-form.tsx', "import { recordMfaEnrolledAction } from '@/actions/mfa'", 'challengeAndVerify({ factorId: mode.factorId, code })', ['code']],
    ['app/(auth)/mfa/mfa-form.tsx', "import { logoutAction } from '@/actions/auth'", 'action={logoutAction}', []],
    ['app/auth/set-up-account/page.tsx', "import { setUpAccountAction } from '@/actions/account-setup'", 'action={setUpAccountAction}', []],
    ['app/auth/confirm-account-email/confirm-account-email-form.tsx', "import { confirmAccountEmailAction } from '@/actions/email-change'", 'useActionState(confirmAccountEmailAction, null)', ['token']],
    ['app/auth/confirm-email-change/confirm-email-change-form.tsx', "import { confirmEmailChangeAction } from '@/actions/auth'", 'useActionState(confirmEmailChangeAction, null)', ['token_hash']],
  ])('%s (%s)', (path, importLine, use, fields) => {
    const src = read(path)
    expect(src).toContain(importLine)
    expect(src).toContain(use)
    for (const name of fields) expect(src).toContain(`name="${name}"`)
  })

  it('"Keep me signed in" starts unticked', () => {
    expect(read('app/(auth)/login/login-form.tsx')).not.toContain('defaultChecked')
  })

  it('"Which portal do you use?" uses the theme colours, so it is readable in light and dark', () => {
    expect(read('app/(auth)/which-portal/page.tsx')).not.toMatch(/#[0-9a-f]{3,8}\b|\b(bg|text|border)-(red|white|black)\b/i)
  })

  it('every page is inside the shared frame', () => {
    for (const p of ['app/(auth)/layout.tsx', 'app/(champion-auth)/layout.tsx', 'app/reset-password/page.tsx', 'app/auth/set-up-account/page.tsx', 'app/auth/confirm-account-email/page.tsx', 'app/auth/confirm-email-change/page.tsx']) {
      expect(read(p), p).toMatch(/<AuthFrame[ >]/)
    }
  })
})

// ── Readability ──────────────────────────────────────────────────────────────

type Rgb = [number, number, number]
const css = read('app/globals.css')
const block = (selector: string) => [...css.matchAll(new RegExp(`(?:^|\\n)${selector} \\{([^}]*)\\}`, 'g'))].map(m => m[1]).join('\n')
const tokens = { light: block(':root'), dark: block(':root\\.hmm-dark') }

function colour(theme: 'light' | 'dark', name: string, under?: Rgb): Rgb {
  const value = tokens[theme].match(new RegExp(`--hmm-${name}:\\s*([^;]+);`))?.[1].trim()
  if (!value) throw new Error(`no --hmm-${name} in ${theme}`)
  if (value.startsWith('#')) return [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)) as Rgb
  const [r, g, b, a] = value.match(/[\d.]+/g)!.map(Number)
  return [r, g, b].map((v, i) => v * a + under![i] * (1 - a)) as Rgb
}
function luminance(c: Rgb): number {
  const [r, g, b] = c.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each(['light', 'dark'] as const)('%s: text passes 4.5:1', theme => {
  // auth.module.css: the form side is the page colour in light, the surface colour in dark.
  const panel = colour(theme, theme === 'light' ? 'page' : 'surface')
  const field = colour(theme, theme === 'light' ? 'surface' : 'page')

  it.each(['ink', 'ink-2', 'link', 'err', 'amber-ink'])('%s on the form side', name => {
    expect(contrast(colour(theme, name), panel)).toBeGreaterThanOrEqual(4.5)
  })
  it('placeholder in a text box', () => {
    expect(contrast(colour(theme, 'placeholder'), field)).toBeGreaterThanOrEqual(4.5)
  })
  it.each(['ok-soft', 'warn-soft', 'err-soft', 'subtle'])('message text on %s', name => {
    const bg = colour(theme, name, panel)
    expect(contrast(colour(theme, 'ink'), bg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(colour(theme, 'ink-2'), colour(theme, 'subtle', panel))).toBeGreaterThanOrEqual(4.5)
  })
  it('amber button', () => {
    for (const bg of ['amber', 'amber-hover']) {
      expect(contrast(colour(theme, 'on-amber'), colour(theme, bg))).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('focus ring', () => {
  const files = readdirSync('components/auth').filter(f => f.endsWith('.tsx')).map(f => `components/auth/${f}`)
    .concat('app/(auth)/login/login-form.tsx', 'app/(auth)/reset-password/reset-password-form.tsx')
  it.each(files)('%s: every focus-visible outline width also sets the solid style', path => {
    for (const line of read(path).split('\n').filter(l => /focus-visible:outline-\d/.test(l))) {
      expect(line).toContain('focus-visible:outline-solid')
    }
  })
})
