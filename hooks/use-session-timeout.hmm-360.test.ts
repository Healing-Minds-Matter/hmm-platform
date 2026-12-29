// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionTimeout } from './use-session-timeout'
import { SessionTimeoutModal } from '@/components/session-timeout-modal'

function Probe() {
  const { showWarning } = useSessionTimeout({ signedInAt: null, keepSignedIn: false, onTimeout: () => {}, onHeartbeat: () => {} })
  return h('p', null, showWarning ? 'warning' : 'active')
}

beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-29T00:00:00Z') }); window.localStorage.clear() })
afterEach(() => vi.useRealTimers())

describe('HMM-360 AC-a: mouse movement alone is not activity', () => {
  it('the warning appears at 28 minutes even with the mouse moving', () => {
    render(h(Probe))
    for (let m = 0; m < 28; m++) {
      act(() => { vi.advanceTimersByTime(60_000); fireEvent.mouseMove(window) })
    }
    expect(screen.getByText('warning')).toBeTruthy()
  })
  it('a key press still counts', () => {
    render(h(Probe))
    for (let m = 0; m < 28; m++) {
      act(() => { vi.advanceTimersByTime(60_000); fireEvent.keyDown(window, { key: 'a' }) })
    }
    expect(screen.getByText('active')).toBeTruthy()
  })
})

describe('HMM-360 AC-d: the warning has "Stay signed in" and "Sign out", both by keyboard', () => {
  it('Tab moves between the two buttons, and Sign out signs out', () => {
    const onSignOut = vi.fn()
    render(h(SessionTimeoutModal, { secondsLeft: 100, onStayActive: () => {}, onSignOut }))
    const stay = screen.getByRole('button', { name: 'Stay signed in' })
    const out = screen.getByRole('button', { name: 'Sign out' })
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(document.activeElement).toBe(stay)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(out)
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(stay)
    fireEvent.click(out)
    expect(onSignOut).toHaveBeenCalledTimes(1)
  })
  it('the portal frame passes a sign-out to the warning', () => {
    expect(readFileSync(join(process.cwd(), 'components/dashboard-client-layout.tsx'), 'utf8')).toMatch(/onSignOut=\{\(\) => startTransition\(\(\) => logoutAction\(\)\)\}/)
  })
})
