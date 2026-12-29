import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  ILLUSTRATION_MEDIA_QUERY,
  isIllustrationScreen,
  subscribeToIllustrationScreen,
} from './auth-illustration'

const root = join(__dirname, '..')
const panelSource = readFileSync(join(root, 'components/auth/auth-shell.tsx'), 'utf8')

function fakeWindow(matches: boolean) {
  const query = {
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
  const win = { matchMedia: vi.fn(() => query as unknown as MediaQueryList) }
  return { win, query }
}

describe('isIllustrationScreen', () => {
  it('is false on the server (no window), so phones never get the images in the HTML', () => {
    expect(isIllustrationScreen(undefined)).toBe(false)
  })

  it('is false on a narrow screen', () => {
    const { win } = fakeWindow(false)
    expect(isIllustrationScreen(win)).toBe(false)
    expect(win.matchMedia).toHaveBeenCalledWith(ILLUSTRATION_MEDIA_QUERY)
  })

  it('is true on a wide screen', () => {
    expect(isIllustrationScreen(fakeWindow(true).win)).toBe(true)
  })

  it('is false when matchMedia is missing', () => {
    expect(isIllustrationScreen({} as Pick<Window, 'matchMedia'>)).toBe(false)
  })
})

describe('subscribeToIllustrationScreen', () => {
  it('listens for breakpoint changes and stops on unsubscribe', () => {
    const { win, query } = fakeWindow(false)
    const onChange = vi.fn()
    const unsubscribe = subscribeToIllustrationScreen(onChange, win)
    expect(query.addEventListener).toHaveBeenCalledWith('change', onChange)
    unsubscribe()
    expect(query.removeEventListener).toHaveBeenCalledWith('change', onChange)
  })

  it('is a safe no-op without a window', () => {
    expect(() => subscribeToIllustrationScreen(() => {}, undefined)()).not.toThrow()
  })
})

// Redesign (HMM-319): the old picture panel became the calm video panel in
// auth-shell.tsx. The same rule applies: phones must not download it.
describe('panel media is for wide screens only', () => {
  it('uses the same width as Tailwind lg, where the panel becomes full height', () => {
    expect(ILLUSTRATION_MEDIA_QUERY).toBe('(min-width: 1024px)')
    expect(panelSource).toContain('lg:order-last')
  })

  it('only draws the video behind the wide-screen check', () => {
    expect(panelSource.match(/<video\s/g)).toHaveLength(1)
    expect(panelSource).toMatch(/\{wide && <video\s/)
  })

  it('starts without it on the server render (server snapshot is false)', () => {
    expect(panelSource).toMatch(/isIllustrationScreen\(\), \(\) => false\)/)
  })
})
