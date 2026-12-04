import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/purge-deleted-files.server', () => ({
  purgeAfterDays: () => 30,
  purgeDeletedResourceFiles: vi.fn(async () => ({ purged: 0 })),
}))

import { purgeDeletedResourceFiles } from '@/lib/purge-deleted-files.server'
import { GET } from './route'

const call = (authorization?: string) =>
  GET(new Request('https://hmm.test/api/cron/purge-deleted-files', { headers: authorization ? { authorization } : {} }))

// Release review L1: wrong, right and missing cron secret.
describe('GET /api/cron/purge-deleted-files', () => {
  beforeEach(() => { vi.stubEnv('CRON_SECRET', 'cron-secret-123'); vi.mocked(purgeDeletedResourceFiles).mockClear() })
  afterEach(() => vi.unstubAllEnvs())

  it('the right secret runs the clean-up', async () => {
    const res = await call('Bearer cron-secret-123')
    expect(res.status).toBe(200)
    expect(purgeDeletedResourceFiles).toHaveBeenCalledTimes(1)
  })

  it('a wrong secret is refused and nothing runs', async () => {
    expect((await call('Bearer cron-secret-12')).status).toBe(401)
    expect((await call('Bearer nope')).status).toBe(401)
    expect(purgeDeletedResourceFiles).not.toHaveBeenCalled()
  })

  it('no Authorization header is refused', async () => {
    expect((await call()).status).toBe(401)
    expect(purgeDeletedResourceFiles).not.toHaveBeenCalled()
  })

  it('with CRON_SECRET not set, even "Bearer " is refused', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await call('Bearer ')).status).toBe(401)
    expect(purgeDeletedResourceFiles).not.toHaveBeenCalled()
  })
})
