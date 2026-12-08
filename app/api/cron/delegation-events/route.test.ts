import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/delegations.server', () => ({
  logDelegationTimeEvents: vi.fn(async () => ({ activated: 1, expired: 0 })),
}))

import { logDelegationTimeEvents } from '@/lib/delegations.server'
import { GET } from './route'

const call = (authorization?: string) =>
  GET(new Request('https://hmm.test/api/cron/delegation-events', { headers: authorization ? { authorization } : {} }))

// Story 9.4 Sc05 (HMM-473): only Vercel Cron, with the secret, can run the job.
describe('GET /api/cron/delegation-events', () => {
  beforeEach(() => { vi.stubEnv('CRON_SECRET', 'cron-secret-123'); vi.mocked(logDelegationTimeEvents).mockClear() })
  afterEach(() => vi.unstubAllEnvs())

  it('the right secret runs the job and returns the counts', async () => {
    const res = await call('Bearer cron-secret-123')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ activated: 1, expired: 0 })
    expect(logDelegationTimeEvents).toHaveBeenCalledTimes(1)
  })

  it('a wrong or missing secret is refused and nothing runs', async () => {
    expect((await call('Bearer nope')).status).toBe(401)
    expect((await call()).status).toBe(401)
    vi.stubEnv('CRON_SECRET', '')
    expect((await call('Bearer ')).status).toBe(401)
    expect(logDelegationTimeEvents).not.toHaveBeenCalled()
  })

  it('a failure returns 500 without details', async () => {
    vi.mocked(logDelegationTimeEvents).mockRejectedValueOnce(new Error('audit insert: secret detail'))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await call('Bearer cron-secret-123')
    expect(res.status).toBe(500)
    expect(await res.text()).toBe('Delegation logging failed')
    err.mockRestore()
  })
})
