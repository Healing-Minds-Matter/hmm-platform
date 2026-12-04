import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { isCronRequestAuthorized } from '@/lib/cron-auth.server'

// Release review L1: the cron secret is compared in constant time.
describe('isCronRequestAuthorized', () => {
  const SECRET = 'cron-secret-123'

  it('the right secret is let in', () => {
    expect(isCronRequestAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true)
  })

  it('a wrong secret is refused, including one of a different length or a near miss', () => {
    expect(isCronRequestAuthorized('Bearer wrong', SECRET)).toBe(false)
    expect(isCronRequestAuthorized(`Bearer ${SECRET}x`, SECRET)).toBe(false)
    expect(isCronRequestAuthorized(`Bearer cron-secret-124`, SECRET)).toBe(false)
    expect(isCronRequestAuthorized(SECRET, SECRET)).toBe(false)
  })

  it('a missing header is refused', () => {
    expect(isCronRequestAuthorized(null, SECRET)).toBe(false)
    expect(isCronRequestAuthorized('', SECRET)).toBe(false)
  })

  it('without CRON_SECRET set, nothing is let in', () => {
    expect(isCronRequestAuthorized('Bearer ', '')).toBe(false)
    expect(isCronRequestAuthorized('Bearer undefined', undefined)).toBe(false)
  })
})
