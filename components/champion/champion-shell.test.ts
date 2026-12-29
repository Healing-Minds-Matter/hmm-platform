// @vitest-environment jsdom
// The Champion frame: only the look is new, so these check the behaviour is
// the same as before, and that Super Admins still get their own frame.
import { createElement as h } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  pathname: '/champion',
  refresh: vi.fn(),
  markRead: vi.fn(async () => {}),
  logout: vi.fn(async () => {}),
  warning: false,
  stayActive: vi.fn(),
}))
vi.mock('next/navigation', () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ refresh: mocks.refresh }) }))
vi.mock('@/actions/certificates', () => ({ markNotificationsReadAction: mocks.markRead }))
vi.mock('@/actions/auth', () => ({ logoutAction: mocks.logout, sessionHeartbeatAction: vi.fn(), sessionTimeoutLogoutAction: vi.fn() }))
vi.mock('@/hooks/use-session-timeout', () => ({
  useSessionTimeout: () => ({ showWarning: mocks.warning, secondsLeft: 95, stayActive: mocks.stayActive }),
}))

import { DashboardClientLayout } from '@/components/dashboard-client-layout'
import { fill, timeAgo } from '@/lib/champion/text'
import { initials } from './account-menu'

// jsdom has no layout, so every element reports zero boxes; treat them all as on screen.
beforeAll(() => {
  HTMLElement.prototype.getClientRects = function () { return [{}] as unknown as DOMRectList }
})
beforeEach(() => {
  mocks.pathname = '/champion'
  mocks.warning = false
  vi.clearAllMocks()
})
afterEach(() => {
  cleanup()
  document.documentElement.className = ''
})

const NOTES = [
  { id: 'n1', body: 'A certificate expires soon.', created_at: new Date().toISOString(), read: false, href: '/champion/certifications' },
  { id: 'n2', body: 'An older note.', created_at: new Date(Date.now() - 86400000).toISOString(), read: true, href: null },
]

function open(role: 'champion' | 'super_admin' = 'champion', props: { collapsed?: boolean; notes?: typeof NOTES } = {}) {
  const notifications = props.notes ?? NOTES
  return render(h(DashboardClientLayout, {
    profile: { full_name: 'Sample Person', role },
    bell: { notifications, unread: notifications.filter(n => !n.read).length },
    signedInAt: null, keepSignedIn: false, initialTheme: 'light', initialSidebarCollapsed: props.collapsed ?? false,
    children: h('p', null, 'Page content'),
  }))
}
const sidebar = () => document.getElementById('hmm-sidebar')!
const links = (el: HTMLElement) => within(el).getAllByRole('link').map(a => a.getAttribute('href'))

describe('who gets which frame', () => {
  it('Champion: the new frame, with the same pages in the same order', () => {
    const { container } = open()
    expect(container.querySelector('[data-portal="champion"]')).not.toBeNull()
    expect(links(sidebar())).toEqual([
      '/champion', '/champion', '/champion/gatekeepers', '/champion/certifications',
      '/champion/events', '/champion/announcements', '/champion/resources',
    ])
    expect(screen.getByText('Page content')).toBeTruthy()
  })

  it('Super Admin: their own frame, with none of the Champion colours or links', () => {
    mocks.pathname = '/super-admin'
    const { container } = open('super_admin')
    expect(container.querySelector('[data-portal]')).toBeNull()
    expect(container.querySelector('a[href^="/champion"]')).toBeNull()
    expect(container.querySelector('a[href="/super-admin/permissions"]')).not.toBeNull()
  })
})

describe('menu', () => {
  it('marks only the current page', () => {
    mocks.pathname = '/champion/events/123'
    open()
    const current = within(sidebar()).getAllByRole('link').filter(a => a.getAttribute('aria-current') === 'page')
    expect(current.map(a => a.getAttribute('href'))).toEqual(['/champion/events'])
  })

  it('collapses, keeps every link name, and remembers the choice', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse menu' }))
    expect(screen.getByRole('button', { name: 'Expand menu' }).getAttribute('aria-expanded')).toBe('false')
    expect(within(sidebar()).getByRole('link', { name: 'Gatekeepers' })).toBeTruthy()
    expect(document.cookie).toContain('hmm-side=mini')
  })

  it('has no search box, language switch or "Mark all as read"', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: /^Notifications/ }))
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.queryByText(/mark all/i)).toBeNull()
    expect(screen.queryByText('සිං')).toBeNull()
  })
})

it('light / dark switches the page and is remembered', () => {
  open()
  fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
  expect(document.documentElement.classList.contains('hmm-dark')).toBe(true)
  expect(document.cookie).toContain('hmm-theme=dark')
  fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }))
  expect(document.documentElement.classList.contains('hmm-dark')).toBe(false)
})

describe('notifications', () => {
  it('opening marks the unread ones read, and they still show as new', async () => {
    open()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Notifications, 1 unread' })) })
    expect(mocks.markRead).toHaveBeenCalledWith(['n1'])
    expect(mocks.refresh).toHaveBeenCalled()
    const list = screen.getByRole('dialog', { name: 'Notifications' })
    expect(within(list).getByText('1 new')).toBeTruthy()
    expect(within(list).getByRole('link').getAttribute('href')).toBe('/champion/certifications')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull()
  })

  it('says so when there are none, and marks nothing', () => {
    open('champion', { notes: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }))
    expect(screen.getByText('You’re all caught up.')).toBeTruthy()
    expect(mocks.markRead).not.toHaveBeenCalled()
  })
})

describe('account menu', () => {
  const openMenu = () => {
    const button = screen.getByRole('button', { name: /Account menu/ })
    fireEvent.click(button)
    return button
  }

  it('links to the profile and dashboard; Esc closes it and returns focus', () => {
    open()
    const button = openMenu()
    expect(screen.getByRole('menuitem', { name: 'My profile' }).getAttribute('href')).toBe('/champion/profile')
    expect(screen.getByRole('menuitem', { name: 'Dashboard' }).getAttribute('href')).toBe('/champion')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('log out asks first: Cancel has focus and keeps you signed in', () => {
    open()
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Log out of HMM?' })
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' })
    expect(document.activeElement).toBe(cancel)
    fireEvent.click(cancel)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(mocks.logout).not.toHaveBeenCalled()
  })

  it('confirming logs out once', async () => {
    open()
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }))
    await act(async () => { fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Log out' })) })
    expect(mocks.logout).toHaveBeenCalledTimes(1)
  })
})

it('the session warning still shows, and "Stay signed in" keeps the session', () => {
  mocks.warning = true
  open()
  const dialog = screen.getByRole('alertdialog', { name: 'Session expiring soon' })
  expect(dialog.textContent).toContain('1:35')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Stay signed in' }))
  expect(mocks.stayActive).toHaveBeenCalled()
})

it('text helpers', () => {
  expect(fill('{n} new', { n: 3 })).toBe('3 new')
  expect(fill('{other}', { n: 3 })).toBe('{other}')
  const now = Date.parse('2026-12-17T12:00:00Z')
  expect(timeAgo('2026-12-17T12:00:00Z', now)).toBe('just now')
  expect(timeAgo('2026-12-17T11:55:00Z', now)).toBe('5 min ago')
  expect(timeAgo('2026-12-17T09:00:00Z', now)).toBe('3 h ago')
  expect(timeAgo('2026-12-16T12:00:00Z', now)).toBe('yesterday')
  expect(timeAgo('2026-12-13T12:00:00Z', now)).toBe('4 days ago')
  expect(initials('  Sample Middle Person ')).toBe('SM')
})
