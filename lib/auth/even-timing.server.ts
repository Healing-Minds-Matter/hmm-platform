import 'server-only'

/**
 * Release review L5: Forgot password answers after at least this long, whether
 * or not the email belongs to an account, so the wait never shows which it is.
 * Long enough to cover the account lookup and Supabase sending the reset email.
 */
export const FORGOT_PASSWORD_MIN_MS = 2000

/** Runs `work`, then waits until at least `minMs` has passed since it started (also when it fails). */
export async function withMinimumDuration<T>(work: () => Promise<T>, minMs = FORGOT_PASSWORD_MIN_MS): Promise<T> {
  const started = Date.now()
  try {
    return await work()
  } finally {
    const wait = minMs - (Date.now() - started)
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
  }
}
