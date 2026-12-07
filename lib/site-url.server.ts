import 'server-only'

export const MISSING_SITE_URL_MESSAGE =
  'NEXT_PUBLIC_SITE_URL is not set. Set it to the site address (for example https://portal.example.org) in the hosting settings: email links cannot be built without it.'

/**
 * Release review L2: the site address used to build links in emails (reset,
 * email change, account setup). If it is missing on a deployed site, stop with
 * a clear error instead of emailing links to http://localhost:3000.
 * Local development (and tests) still fall back to localhost.
 */
export function siteUrl(env: { NEXT_PUBLIC_SITE_URL?: string; NODE_ENV?: string } = process.env): string {
  const url = env.NEXT_PUBLIC_SITE_URL?.trim()
  if (url) return url
  if (env.NODE_ENV === 'production') throw new Error(MISSING_SITE_URL_MESSAGE)
  return 'http://localhost:3000'
}
