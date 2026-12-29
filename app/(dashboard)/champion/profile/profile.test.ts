// @vitest-environment jsdom
// Champion My profile (Champion redesign 15): the same reads with the
// Champion's own access, nothing newly editable, the Change password sheet
// with the live rules, wording and browser confirm, and the figure cards'
// data.
import { readFileSync, readdirSync } from 'node:fs'
import { createElement as h, type ReactElement } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { languageOptions as superAdminLanguageOptions } from '@/app/(dashboard)/super-admin/profile/profile-model'
import { certFigures, languageLabel, languageOptions, memberSince, OFFERED_LANGUAGES, passwordAgeText } from './profile-model'

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => '/champion/profile',
  useSearchParams: () => new URLSearchParams(),
  redirect: (to: string) => { throw new Error(`redirect ${to}`) },
}))
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
}))
vi.mock('server-only', () => ({}))
const actions = vi.hoisted(() => ({
  changePassword: vi.fn(async (): Promise<object> => ({ success: true })),
  forgot: vi.fn(async (): Promise<{ sent?: true; error?: string }> => ({ sent: true })),
  updateProfile: vi.fn(async () => ({ success: true })),
}))
vi.mock('@/actions/auth', () => ({ changePasswordAction: actions.changePassword, sendOwnPasswordResetAction: actions.forgot }))
vi.mock('@/actions/profile', () => ({ updateProfileAction: actions.updateProfile }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/champion/login' }))

// ── A fake Supabase that records every read ────────────────────────────────
type Call = [string, ...unknown[]]
const db = vi.hoisted(() => ({
  queries: [] as { table: string; calls: Call[] }[],
  rpcs: [] as string[],
  role: 'champion',
  clubId: 'club-1' as string | null,
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) },
    rpc: async (fn: string) => {
      db.rpcs.push(fn)
      return fn === 'my_password_changed_at'
        ? { data: '2026-11-13T04:00:00Z', error: null }
        : { data: [{ category: 'announcements', key: 'publish_club_announcements', label: 'Publish Club Announcements' }], error: null }
    },
    from(table: string) {
      const q = { table, calls: [] as Call[] }
      db.queries.push(q)
      const b: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'single']) b[m] = (...a: unknown[]) => { q.calls.push([m, ...a]); return b }
      const profile = { id: 'me', full_name: 'ZZ Casey Champion', email: 'casey@example.com', phone: null, role: db.role, title: null, preferred_language: 'en', office_location: null, club_id: db.clubId, created_at: '2026-01-31T20:00:00Z', clubs: db.clubId ? { name: 'ZZ Practice Club' } : null }
      b.then = (ok: (r: unknown) => unknown) => Promise.resolve(table === 'profiles' && q.calls.some(c => c[0] === 'single') ? { data: profile, error: null } : { data: null, count: 5, error: null }).then(ok)
      return b
    },
  }),
}))
vi.mock('@/lib/cert-summary.server', () => ({
  loadCertSummary: async () => ({
    byHolder: new Map([['me', [{ id: 'c1', holder_id: 'me', type_id: 't1', status: 'valid', achieved_on: '2026-03-02', expires_on: '2028-03-02' }]]]),
    types: [{ id: 't1', name: 'ZZ Youth Wellbeing First Aid', code: 'ZZ-YWFA', status: 'active' }],
  }),
}))

const DIR = 'app/(dashboard)/champion/profile'
const files = () => readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))

describe('helpers', () => {
  it('language: English plus a saved Sinhala or Tamil, the same rule as #159 (HMM-503)', () => {
    for (const saved of ['en', 'si', 'ta', null, '']) {
      expect(languageOptions(saved).map(l => l.value)).toEqual(superAdminLanguageOptions(saved).map(l => l.value))
    }
    expect(languageOptions('si').map(l => l.label)).toEqual(['English (Primary)', 'Sinhala'])
    expect(languageLabel('ta')).toBe('Tamil')
    expect(languageLabel('')).toBe('English (Primary)')
  })
  it('language: only English is offered, Sinhala/Tamil commented out the HMM-507 way', () => {
    expect(OFFERED_LANGUAGES.map(l => l.value)).toEqual(['en'])
    expect(languageOptions('ta').map(l => l.value)).toEqual(['en', 'ta'])
    expect(languageOptions('fr').map(l => l.value)).toEqual(['en'])
    const src = readFileSync(`${DIR}/profile-model.ts`, 'utf8')
    expect(src).toContain('remove the comment marks below to offer them again (HMM-507)')
    expect(src).toMatch(/\/\/ \{ value: 'si', label: 'Sinhala' \},\r?\n\s*\/\/ \{ value: 'ta', label: 'Tamil' \},/)
  })
  it('password line and member since, in the live wording and Sri Lanka time', () => {
    const now = new Date('2026-12-18T09:00:00Z')
    expect(passwordAgeText(null, now)).toBe('Never changed since account creation')
    expect(passwordAgeText('2026-12-18T02:00:00Z', now)).toBe('Last changed today')
    expect(passwordAgeText('2026-12-17T09:00:00Z', now)).toBe('Last changed 1 day ago')
    expect(passwordAgeText('2026-11-13T09:00:00Z', now)).toBe('Last changed 35 days ago')
    expect(memberSince('2026-01-31T20:00:00Z')).toBe('February 2026') // 1 Feb, 1:30 am in Sri Lanka
  })
  it('the Certifications card counts the Champion’s own current certificates', () => {
    expect(certFigures([{ status: 'valid' }, { status: 'expiring_soon' }])).toMatchObject({ total: 2, note: '1 valid, 1 expiring soon' })
    expect(certFigures([{ status: 'valid' }, { status: 'expired' }]).note).toBe('1 valid, 0 expiring soon, 1 expired')
    expect(certFigures([]).bar).toEqual([])
  })
})

describe('loading: the Champion’s own access only', () => {
  beforeEach(() => { db.queries = []; db.rpcs = []; db.role = 'champion'; db.clubId = 'club-1' })
  const load = async () => (await import('./load-profile')).loadChampionProfile()

  it('the same profile read as before, plus the dashboard’s active Gatekeepers count for the own club', async () => {
    const data = await load()
    expect(db.queries[0]).toEqual({ table: 'profiles', calls: [
      ['select', 'id, full_name, email, phone, role, title, preferred_language, office_location, club_id, created_at, clubs!profiles_club_id_fkey(name)'],
      ['eq', 'id', 'me'], ['single'],
    ] })
    expect(db.queries[1]).toEqual({ table: 'profiles', calls: [
      ['select', 'id', { count: 'exact', head: true }], ['eq', 'club_id', 'club-1'], ['eq', 'role', 'gatekeeper'], ['eq', 'is_active', true],
    ] })
    expect(db.queries).toHaveLength(2)
    expect(db.rpcs).toEqual(['my_password_changed_at', 'my_access_list'])
    expect(data).toMatchObject({ clubName: 'ZZ Practice Club', activeGatekeepers: 5, myCertStatus: 'certified', passwordChangedAt: '2026-11-13T04:00:00Z' })
  })

  it('no club: no Gatekeeper count', async () => {
    db.clubId = null
    expect((await load()).activeGatekeepers).toBeNull()
    expect(db.queries).toHaveLength(1)
  })

  it('anyone else is sent away, as before', async () => {
    db.role = 'super_admin'
    await expect(load()).rejects.toThrow('redirect /super-admin')
  })

  it('no admin client or service key anywhere in the folder; only the status labels from Super Admin', () => {
    for (const f of files()) {
      const src = readFileSync(`${DIR}/${f}`, 'utf8')
      expect(src, f).not.toMatch(/createAdminClient|SERVICE_ROLE|SERVICE_KEY/)
      const sa = [...src.matchAll(/from\s+['"]@\/app\/\(dashboard\)\/super-admin\/([^'"]+)['"]/g)].map(m => m[1])
      expect(sa.every(m => m === 'gatekeepers/gatekeeper-status'), `${f}: ${sa}`).toBe(true)
    }
  })
})

describe('the page', () => {
  // Loading the page's modules is the slow part: do it once, with its own time allowance,
  // so a busy full-suite run can't time out a test half-way (and leave its render behind).
  let mods: [typeof import('./load-profile'), typeof import('./profile-screen')]
  beforeAll(async () => { mods = await Promise.all([import('./load-profile'), import('./profile-screen')]) }, 60_000)
  // "Last changed N days ago" depends on today: fix the date (Date only, so waitFor's timers still run).
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-18T09:00:00Z')) })
  afterEach(() => { cleanup(); vi.useRealTimers() })
  const show = async () => {
    db.role = 'champion'; db.clubId = 'club-1'
    const [{ loadChampionProfile }, { ProfileScreen }] = mods
    const el = ProfileScreen({ data: await loadChampionProfile() }) as ReactElement
    // CertificatesSection is an async server component: leave it out here.
    const strip = (node: unknown): unknown => {
      if (!node || typeof node !== 'object') return node
      if (Array.isArray(node)) return node.map(strip)
      const n = node as ReactElement<{ children?: unknown }>
      if ((n.type as { name?: string })?.name === 'CertificatesSection') return null
      return n.props && 'children' in n.props ? { ...n, props: { ...n.props, children: strip(n.props.children) } } : n
    }
    return render(strip(el) as ReactElement)
  }

  it('only the five fields as before are editable; email, club and role are read-only', async () => {
    await show()
    const names = [...document.querySelectorAll('form input, form select, form textarea')].map(i => (i as HTMLInputElement).name)
    expect([...new Set(names)].sort()).toEqual(['full_name', 'office_location', 'phone', 'preferred_language', 'title'])
    expect(screen.getByText('casey@example.com').closest('form')).toBeNull()
    expect(screen.getByText('Used for sign-in. Only a Super Admin can change it.')).toBeTruthy()
    expect(screen.getByText('ZZ Practice Club')).toBeTruthy()
    expect(screen.getByText('Publish Club Announcements')).toBeTruthy()
    expect(screen.getByText('Last changed 35 days ago')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copy sign-in email' })).toBeTruthy()
    expect(screen.getAllByRole('radio').map(r => (r as HTMLInputElement).value)).toEqual(['en'])
    // No job title: the side panel says "Champion" under the name (prototype).
    expect(document.querySelector('aside small')!.textContent).toBe('Champion')
    expect(screen.getByText('February 2026')).toBeTruthy()
  })

  it('figure cards: status, count and the club’s active Gatekeepers', async () => {
    await show()
    expect(screen.getByRole('heading', { name: 'Certification status' }).closest('article')!.textContent).toContain('Certified')
    expect(screen.getByRole('heading', { name: 'Certifications' }).closest('article')!.textContent).toContain('1 valid, 0 expiring soon')
    const gk = screen.getByRole('heading', { name: 'Active Gatekeepers' }).closest('article')!
    expect(gk.textContent).toContain('5')
    expect(gk.querySelector('a')!.getAttribute('href')).toBe('/champion/gatekeepers')
    expect(screen.getAllByRole('link', { name: /Change/ }).map(a => a.getAttribute('href'))).toEqual(['/champion/profile/change-password', '/champion/profile/change-password'])
  })

  it('saving uses the same action, shows the live message and refreshes the side panel', async () => {
    await show()
    nav.refresh.mockClear()
    fireEvent.change(document.getElementById('title')!, { target: { value: 'ZZ Club Coordinator' } })
    await act(async () => { fireEvent.submit(document.querySelector('form')!) })
    await waitFor(() => expect(screen.getByText('Profile updated successfully.')).toBeTruthy())
    expect(actions.updateProfile).toHaveBeenCalled()
    expect(nav.refresh).toHaveBeenCalled()
  })

  it('Discard and Save stay off until something changes; Discard puts back the saved values (prototype)', async () => {
    await show()
    const discard = screen.getByRole('button', { name: 'Discard' }) as HTMLButtonElement
    const save = screen.getByRole('button', { name: /Save Changes/ }) as HTMLButtonElement
    expect([discard.disabled, save.disabled]).toEqual([true, true])
    expect(screen.queryByText('Unsaved changes')).toBeNull()
    const title = document.getElementById('title') as HTMLInputElement
    fireEvent.change(title, { target: { value: 'ZZ Club Coordinator' } })
    expect([discard.disabled, save.disabled]).toEqual([false, false])
    expect(screen.getByText('Unsaved changes')).toBeTruthy()
    fireEvent.click(discard)
    expect(title.value).toBe('')
    expect(screen.getByText('Changes discarded.')).toBeTruthy()
    expect([discard.disabled, save.disabled]).toEqual([true, true])
  })
})

describe('Change password sheet', () => {
  let sheet: typeof import('./change-password-sheet')
  beforeAll(async () => { sheet = await import('./change-password-sheet') }, 60_000)
  beforeEach(() => { nav.back.mockClear(); nav.refresh.mockClear(); nav.push.mockClear(); actions.changePassword.mockClear(); actions.forgot.mockClear() })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })
  const open = async (standalone = false) => {
    return render(h(sheet.ChangePasswordSheet, { standalone }))
  }
  const fill = () => {
    fireEvent.change(document.getElementById('currentPassword')!, { target: { value: 'Old-Password-1!' } })
    fireEvent.change(document.getElementById('newPassword')!, { target: { value: 'New-Password-2!' } })
    fireEvent.change(document.getElementById('confirm')!, { target: { value: 'New-Password-2!' } })
  }

  it('the live wording and rules; boxes at 16px; Update Password stays clickable so the server decides', async () => {
    await open()
    const sheet = screen.getByRole('dialog')
    for (const text of [
      'Change Account Password', 'Forgot current password?', 'Password Requirements',
      'Minimum 12 characters in length', 'At least one uppercase letter (A-Z)', 'At least one lowercase letter (a-z)',
      'At least one numeric digit (0-9)', 'At least one special symbol (!@#$%^&*)', 'Cannot match last 5 previous passwords',
      'Session Revocation Guarantee:', '* Required',
    ]) expect(sheet.textContent, text).toContain(text)
    for (const id of ['currentPassword', 'newPassword', 'confirm']) expect(document.getElementById(id)!.className).toContain('text-[16px]')
    expect((screen.getByRole('button', { name: /Update Password/ }) as HTMLButtonElement).disabled).toBe(false)
    fill()
    expect(sheet.textContent).toContain('Passwords match successfully')
    expect(sheet.textContent).toContain('Password Strength: Strong')
  })

  it('"Forgot current password?" asks in the sheet, emails your own address and keeps you signed in (HMM-359)', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Forgot current password?' }))
    expect(screen.getByText('We’ll email a reset link to your sign-in address. You’ll stay signed in.')).toBeTruthy()
    // The first Cancel is the one in the reset-link box (above the sheet footer's).
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    expect(screen.queryByText('We’ll email a reset link to your sign-in address. You’ll stay signed in.')).toBeNull()
    expect(actions.forgot).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Forgot current password?' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send reset link' })) })
    expect(actions.forgot).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByText('We’ve sent a reset link to your email. You’re still signed in.')).toBeTruthy())
  })

  it('a refused save keeps the sheet open with the server’s message', async () => {
    actions.changePassword.mockResolvedValueOnce({ fieldErrors: { currentPassword: 'Password change failed. Please check your current password and try again.' } })
    await open()
    fill()
    await act(async () => { fireEvent.submit(document.querySelector('form')!) })
    await waitFor(() => expect(screen.getByText('Password change failed. Please check your current password and try again.')).toBeTruthy())
    expect(nav.back).not.toHaveBeenCalled()
    expect((document.getElementById('newPassword') as HTMLInputElement).value).toBe('New-Password-2!')
  })

  it('opened from the page: after a change, the page refreshes and then the sheet closes', async () => {
    await open()
    fill()
    await act(async () => { fireEvent.submit(document.querySelector('form')!) })
    await waitFor(() => expect(nav.back).toHaveBeenCalledTimes(1))
    expect(nav.refresh).toHaveBeenCalledTimes(1)
    expect(nav.refresh.mock.invocationCallOrder[0]).toBeLessThan(nav.back.mock.invocationCallOrder[0])
  })

  it('opened from its URL: the live "Password changed" message with Back to profile', async () => {
    await open(true)
    fill()
    await act(async () => { fireEvent.submit(document.querySelector('form')!) })
    await waitFor(() => expect(screen.getByText(/Your password has been updated\. If you did not make this change/)).toBeTruthy())
    expect(screen.getByRole('link', { name: '← Back to profile' }).getAttribute('href')).toBe('/champion/profile')
    expect(nav.back).not.toHaveBeenCalled()
  })
})
