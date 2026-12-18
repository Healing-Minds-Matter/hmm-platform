// @vitest-environment jsdom
// HMM-499: a Person search that can't reach the server shows an error by the
// search box instead of taking the whole page down.
import { Component, createElement as h, type ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { search, replace } = vi.hoisted(() => ({
  search: vi.fn<(query: string) => Promise<unknown>>(),
  replace: vi.fn(),
}))
vi.mock('@/actions/permissions', () => ({ searchAssignableUsersAction: search }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))

import { PersonSearch } from './person-search'

const ERROR = 'Couldn’t reach the server. Check your connection and try again.'
const person = (name: string) => ({ id: name, full_name: name, role: 'champion', club_name: 'ZZ Club', allowed_count: 1, total_count: 2 })

// Stands in for the page's error screen and for Next's redirect handling:
// whatever reaches it has replaced the page.
let caught: unknown
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { caught = e }
  render() { return this.state.failed ? null : this.props.children }
}

beforeEach(() => {
  vi.useFakeTimers()
  caught = undefined
  render(h(Boundary, null, h(PersonSearch, {})))
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.resetAllMocks(); vi.restoreAllMocks() })

const box = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Person' })
const type = (value: string) => act(async () => { fireEvent.change(box(), { target: { value } }) })
const wait = (ms = 250) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const status = () => screen.getByRole('status').textContent
const noMatch = () => screen.queryByText(/No active Champion or Gatekeeper matches/)

/** A search that answers only when told to. */
function held() {
  let resolve!: (v: unknown) => void, reject!: (e: unknown) => void
  search.mockImplementationOnce(() => new Promise((res, rej) => { resolve = res; reject = rej }))
  return { resolve: (v: unknown) => act(async () => resolve(v)), reject: (e: unknown) => act(async () => reject(e)) }
}

it('shows the error by the search box when the search fails, and the page stays', async () => {
  search.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await type('ana')
  await wait()
  expect(caught).toBeUndefined()
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toBe(ERROR)
  expect(box().getAttribute('aria-describedby')?.split(' ')).toContain(alert.id)
  expect(box().value).toBe('ana')
  expect(noMatch()).toBeNull()
  expect(status()).toBe('')
})

it('hides earlier results when a later search fails', async () => {
  search.mockResolvedValueOnce([person('ZZ Ana')]).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await type('an')
  await wait()
  expect(screen.getByRole('button', { name: /ZZ Ana/ })).toBeTruthy()
  await type('ana')
  await wait()
  expect(screen.getByRole('alert').textContent).toBe(ERROR)
  expect(screen.queryByRole('button')).toBeNull()
})

it('clears the error on the next keystroke and searches again', async () => {
  search.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce([person('ZZ Ana')])
  await type('an')
  await wait()
  await type('ana')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(box().getAttribute('aria-describedby')).toBe(screen.getByRole('status').id)
  await wait()
  expect(search).toHaveBeenLastCalledWith('ana')
  expect(screen.getByRole('button', { name: /ZZ Ana/ })).toBeTruthy()
  expect(status()).toBe('1 match.')
})

it('passes a redirect on to Next instead of showing the error', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const redirect = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/login;307;' })
  search.mockRejectedValueOnce(redirect)
  await type('ana')
  await wait()
  expect(caught).toBe(redirect)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('still says when nobody matches', async () => {
  search.mockResolvedValueOnce([])
  await type('nobody')
  await wait()
  expect(noMatch()).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('ignores the answer or failure of an older search', async () => {
  const first = held(), second = held(), third = held()
  await type('an')
  await wait()
  await type('ana')
  await wait()
  await type('anab')
  await wait()
  await third.resolve([person('ZZ Anabel')])
  await first.resolve([person('ZZ Old')])
  await second.reject(new TypeError('Failed to fetch'))
  expect(screen.getByRole('button', { name: /ZZ Anabel/ })).toBeTruthy()
  expect(screen.queryByText('ZZ Old')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('keeps the newer error when an older search answers late', async () => {
  const older = held(), newer = held()
  await type('an')
  await wait()
  await type('ana')
  await wait()
  await newer.reject(new TypeError('Failed to fetch'))
  await older.resolve([person('ZZ Old')])
  expect(screen.getByRole('alert').textContent).toBe(ERROR)
  expect(screen.queryByText('ZZ Old')).toBeNull()
})

it('ignores a search still running once the box is cleared or a person is chosen', async () => {
  const cleared = held()
  await type('an')
  await wait()
  await type('')
  await cleared.resolve([person('ZZ Old')])
  expect(screen.queryByText('ZZ Old')).toBeNull()

  search.mockResolvedValueOnce([person('ZZ Ana')])
  await type('ana')
  await wait()
  await type('anab')
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /ZZ Ana/ })) })
  expect(replace).toHaveBeenCalledWith('/super-admin/permissions/check?user=ZZ Ana', { scroll: false })
  await wait()
  expect(search).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('button')).toBeNull()
})

it('waits 250 ms and needs 2 letters, as before', async () => {
  search.mockResolvedValue([])
  await type('a')
  await wait(1000)
  expect(search).not.toHaveBeenCalled()
  await type('an')
  await wait(249)
  expect(search).not.toHaveBeenCalled()
  await wait(1)
  expect(search).toHaveBeenCalledTimes(1)
})
