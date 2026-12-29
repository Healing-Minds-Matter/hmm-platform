// @vitest-environment jsdom
import { createElement as h } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-638: a sign-in too old to change the password (a "Keep me signed in"
// Champion after 24 hours) gets a clear message and a Sign out button, in both
// Change password sheets — before submit when known, or after the save.

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => '/champion/profile',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => h('a', { href }, children) }))
const actions = vi.hoisted(() => ({
  changePassword: vi.fn(async (): Promise<object> => ({ success: true })),
  forgot: vi.fn(async () => ({ sent: true })),
  logout: vi.fn(async () => {}),
}))
vi.mock('@/actions/auth', () => ({
  changePasswordAction: actions.changePassword,
  sendOwnPasswordResetAction: actions.forgot,
  logoutAction: actions.logout,
}))

import { ChangePasswordSheet as ChampionSheet } from '@/app/(dashboard)/champion/profile/change-password-sheet'
import { ChangePasswordSheet as SuperAdminSheet } from '@/app/(dashboard)/super-admin/profile/change-password-sheet'

const MESSAGE = 'For your security, please sign out and sign in again before changing your password.'

beforeEach(() => { actions.changePassword.mockReset(); actions.logout.mockClear() })
afterEach(cleanup)

const sheets = [
  ['Champion', () => h(ChampionSheet, {}), (fresh: boolean) => h(ChampionSheet, { needsFreshSignIn: fresh })],
  ['Super Admin', () => h(SuperAdminSheet, { ageText: 'Changed today' }), (fresh: boolean) => h(SuperAdminSheet, { ageText: 'Changed today', needsFreshSignIn: fresh })],
] as const

describe.each(sheets)('%s Change password sheet (HMM-638)', (_name, plain, withFlag) => {
  it('sign-in known to be too old → the message and Sign out before anything is typed', async () => {
    render(withFlag(true))
    expect(screen.getByRole('alert').textContent).toBe(MESSAGE)
    expect(document.getElementById('currentPassword')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(actions.logout).toHaveBeenCalledTimes(1))
  })

  it('a recent sign-in → the normal form', () => {
    render(withFlag(false))
    expect(document.getElementById('currentPassword')).toBeTruthy()
    expect(screen.queryByText(MESSAGE)).toBeNull()
  })

  it('the save is refused for an old sign-in → the message and Sign out', async () => {
    actions.changePassword.mockResolvedValue({ error: MESSAGE, reauthRequired: true })
    render(plain())
    fireEvent.change(document.getElementById('currentPassword')!, { target: { value: 'Old-Password-1!' } })
    fireEvent.change(document.getElementById('newPassword')!, { target: { value: 'New-Password-2!' } })
    fireEvent.change(document.getElementById('confirm')!, { target: { value: 'New-Password-2!' } })
    await act(async () => { fireEvent.submit(document.querySelector('form')!) })
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(MESSAGE))
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy()
    expect(document.getElementById('currentPassword')).toBeNull()
  })
})
