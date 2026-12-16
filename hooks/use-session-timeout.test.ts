// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionTimeout } from '@/hooks/use-session-timeout'

// HMM-494: the browser half of the session limits.
const MIN = 60_000
const DAY = 24 * 60 * MIN
const T0 = Date.UTC(2026, 11, 16, 4, 0, 0)
const onTimeout = vi.fn()
let root: Root
let warning = false

function Probe({ keep, signedInAt }: { keep: boolean; signedInAt: number }) {
  const { showWarning } = useSessionTimeout({ signedInAt, keepSignedIn: keep, onTimeout, onHeartbeat: () => {} })
  return createElement('p', null, showWarning ? 'warning' : 'none')
}
const render = (keep: boolean, signedInAt = T0) => act(async () => { root.render(createElement(Probe, { keep, signedInAt })) })
// Jump the clock, then let the once-a-second check run.
const at = async (time: number) => {
  await act(async () => { vi.setSystemTime(time - 1000); vi.advanceTimersByTime(1000) })
  warning = document.body.textContent === 'warning'
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers(); vi.setSystemTime(T0)
  onTimeout.mockClear(); window.localStorage.clear()
  const el = document.body.appendChild(document.createElement('div'))
  root = createRoot(el)
})
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.useRealTimers() })

describe('useSessionTimeout', () => {
  it('not ticked: warns at 28 minutes idle and signs out at 30', async () => {
    await render(false)
    await at(T0 + 27 * MIN); expect(warning).toBe(false)
    await at(T0 + 28 * MIN); expect(warning).toBe(true)
    expect(onTimeout).not.toHaveBeenCalled()
    await at(T0 + 30 * MIN); expect(onTimeout).toHaveBeenCalledTimes(1)
  })
  it('ticked: no warning and no sign-out for inactivity, then signed out at 7 days', async () => {
    await render(true)
    for (const idle of [28 * MIN, 29 * MIN, 31 * MIN, 13 * 60 * MIN, 7 * DAY - MIN]) {
      await at(T0 + idle); expect(warning).toBe(false)
    }
    expect(onTimeout).not.toHaveBeenCalled()
    await at(T0 + 7 * DAY); expect(onTimeout).toHaveBeenCalledTimes(1)
  })
  it('a tab left open from an earlier sign-in picks up the new limits after its timer ran out', async () => {
    await render(false)
    await at(T0 + 30 * MIN); expect(onTimeout).toHaveBeenCalledTimes(1)
    await render(true, T0 + 20 * MIN)
    await at(T0 + 5 * DAY); expect(onTimeout).toHaveBeenCalledTimes(1)
    await at(T0 + 7 * DAY + 20 * MIN); expect(onTimeout).toHaveBeenCalledTimes(2)
  })
})
