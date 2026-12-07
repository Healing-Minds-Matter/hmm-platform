import 'server-only'
import { createHash, timingSafeEqual } from 'crypto'

/**
 * Release review L1: is this the Vercel Cron call ("Authorization: Bearer <CRON_SECRET>")?
 * Compared in constant time, so the answer's timing never shows how much of a guess was right.
 * Both sides are hashed first, so different lengths take the same time too.
 * Without CRON_SECRET set, nothing is allowed.
 */
export function isCronRequestAuthorized(authorization: string | null, secret = process.env.CRON_SECRET): boolean {
  if (!secret || authorization === null) return false
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))
}
