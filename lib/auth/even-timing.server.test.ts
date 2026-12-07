import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { FORGOT_PASSWORD_MIN_MS, withMinimumDuration } from '@/lib/auth/even-timing.server'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/** When `run` settles, in fake milliseconds. */
async function settleTime<T>(run: () => Promise<T>) {
  const start = Date.now()
  let end = 0
  const p = run().finally(() => { end = Date.now() })
  p.catch(() => {})
  await vi.advanceTimersByTimeAsync(10_000)
  return { end: end - start, p }
}

// Release review L5.
describe('withMinimumDuration', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('quick and slow work both finish at the minimum time', async () => {
    const quick = await settleTime(() => withMinimumDuration(async () => 'a'))
    const slow = await settleTime(() => withMinimumDuration(async () => { await sleep(700); return 'b' }))
    expect(quick.end).toBe(FORGOT_PASSWORD_MIN_MS)
    expect(slow.end).toBe(FORGOT_PASSWORD_MIN_MS)
    expect(await quick.p).toBe('a')
    expect(await slow.p).toBe('b')
  })

  it('work longer than the minimum is not delayed further', async () => {
    const r = await settleTime(() => withMinimumDuration(() => sleep(3000), 1000))
    expect(r.end).toBe(3000)
  })

  it('a failure still waits the minimum time, then is passed on', async () => {
    const r = await settleTime(() => withMinimumDuration(async () => { throw new Error('boom') }))
    expect(r.end).toBe(FORGOT_PASSWORD_MIN_MS)
    await expect(r.p).rejects.toThrow('boom')
  })
})
