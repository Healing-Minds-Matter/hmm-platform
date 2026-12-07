import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { MISSING_SITE_URL_MESSAGE, siteUrl } from '@/lib/site-url.server'

// Release review L2: no silent localhost fallback on a deployed site.
describe('siteUrl', () => {
  it('uses the configured site address', () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: 'https://portal.example.org', NODE_ENV: 'production' })).toBe('https://portal.example.org')
  })

  it('missing in production: stops with a clear error', () => {
    expect(() => siteUrl({ NODE_ENV: 'production' })).toThrow(MISSING_SITE_URL_MESSAGE)
    expect(() => siteUrl({ NEXT_PUBLIC_SITE_URL: '  ', NODE_ENV: 'production' })).toThrow(/NEXT_PUBLIC_SITE_URL is not set/)
  })

  it('missing in development: falls back to localhost', () => {
    expect(siteUrl({ NODE_ENV: 'development' })).toBe('http://localhost:3000')
    expect(siteUrl({ NODE_ENV: 'test' })).toBe('http://localhost:3000')
  })

  it('reads process.env by default', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://hmm.example.org')
    expect(siteUrl()).toBe('https://hmm.example.org')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => siteUrl()).toThrow(MISSING_SITE_URL_MESSAGE)
    vi.unstubAllEnvs()
  })
})
