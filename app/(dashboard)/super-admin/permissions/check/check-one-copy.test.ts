// @vitest-environment jsdom
// HMM-502: choosing a person on the full page shows them on that page. Before,
// the sheet route caught the move and opened a second copy over it.
import { createElement as h, Fragment, type ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { generateInterceptionRoutesRewrites } from 'next/dist/lib/generate-interception-routes-rewrites'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { search, replace, back, segment } = vi.hoisted(() => ({
  search: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  segment: vi.fn<() => string | null>(),
}))
vi.mock('@/actions/permissions', () => ({ searchAssignableUsersAction: search }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, back }), useSelectedLayoutSegment: segment, usePathname: () => '/' }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))
vi.mock('./load-access', () => ({
  loadAccess: async (_: unknown, user?: string) => user
    ? { kind: 'person', person: { id: user, name: `ZZ ${user}`, role: 'champion', club: null, active: true }, modules: [], allowed: 1, total: 2, error: false }
    : { kind: 'none' },
}))

import InterceptedCheckAccessPage from '../@modal/(.)check/page'
import { CheckAccessButton } from './check-access-button'
import { CheckPage } from './check-page'

const PERMISSIONS = '/super-admin/permissions'
const CHECK = `${PERMISSIONS}/check`

// Next's own rule for when the sheet route takes over a move inside the app.
const [rule] = generateInterceptionRoutesRewrites([`${PERMISSIONS}/(.)check`]) as unknown as { regex: string; has: { value: string }[] }[]
const opensSheet = (from: string, to: string) =>
  new RegExp(rule.regex).test(to) && new RegExp(`^${rule.has[0].value}$`).test(from)

// What is on screen: the page underneath, and the sheet over it, if any.
let pathname: string, page: ReactNode, sheet: ReactNode
let view: ReturnType<typeof render>
const show = () => {
  const ui = h(Fragment, null, h('div', { key: 'page' }, page), h('div', { key: 'sheet' }, sheet))
  if (view) view.rerender(ui)
  else view = render(ui)
}

async function go(to: string) {
  const url = new URL(to, 'http://localhost')
  const props = { searchParams: Promise.resolve({ user: url.searchParams.get('user') ?? undefined }) }
  if (opensSheet(pathname, url.pathname)) {
    sheet = await InterceptedCheckAccessPage(props)
  } else {
    page = await CheckPage(props)
    sheet = null
    pathname = url.pathname
  }
  await act(async () => show())
}

async function choose(id: string) {
  search.mockResolvedValueOnce([{ id, full_name: `ZZ ${id}`, role: 'champion', club_name: null, allowed_count: 1, total_count: 2 }])
  await act(async () => { fireEvent.change(screen.getByRole('searchbox', { name: 'Person' }), { target: { value: 'zz' } }) })
  await act(async () => { await vi.advanceTimersByTimeAsync(250) })
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: new RegExp(`ZZ ${id}`) })) })
  expect(replace).toHaveBeenLastCalledWith(expect.stringMatching(new RegExp(`\\?user=${id}$`)), { scroll: false })
  await go(replace.mock.lastCall![0])
}

beforeEach(() => {
  vi.useFakeTimers()
  view = undefined as never
  page = sheet = null
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.resetAllMocks() })

it('full page: shows each chosen person on the page, with one search box and no sheet', async () => {
  pathname = 'direct visit'
  await go(CHECK)
  for (const id of ['ana', 'ben']) {
    await choose(id)
    expect(screen.getAllByRole('searchbox')).toHaveLength(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(`ZZ ${id}`)).toBeTruthy()
  }
  expect(screen.queryByText('ZZ ana')).toBeNull()
})

it('full page reached by a shared or reloaded ?user= address: the same', async () => {
  pathname = 'direct visit'
  await go(`${CHECK}?user=ana`)
  expect(screen.getByText('ZZ ana')).toBeTruthy()
  await choose('ben')
  expect(screen.getAllByRole('searchbox')).toHaveLength(1)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('ZZ ben')).toBeTruthy()
})

it.each([PERMISSIONS, `${PERMISSIONS}/groups`])('opened from %s: stays a sheet, updates in place, and Close goes back', async from => {
  pathname = from
  await go(CHECK)
  for (const id of ['ana', 'ben']) {
    await choose(id)
    expect(screen.getAllByRole('searchbox')).toHaveLength(1)
    expect(screen.getByRole('dialog').textContent).toContain(`ZZ ${id}`)
    expect(replace).toHaveBeenLastCalledWith(`${CHECK}?user=${id}`, { scroll: false })
  }
  expect(page).toBeNull()
  fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0])
  expect(back).toHaveBeenCalledTimes(1)
})

it('hides the header button on the full page only', () => {
  segment.mockReturnValue('check')
  const { container, rerender } = render(h(CheckAccessButton))
  expect(container.innerHTML).toBe('')
  for (const tab of [null, 'groups', 'effective']) {
    segment.mockReturnValue(tab)
    rerender(h(CheckAccessButton))
    expect(screen.getByRole('link', { name: 'Check a person’s access' }).getAttribute('href')).toBe(CHECK)
  }
})
