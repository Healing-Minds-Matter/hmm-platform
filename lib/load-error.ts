// HMM-631: a read that fails must not look like "no data". Dashboards and
// lists show LOAD_ERROR_TEXT (components/load-error.tsx) in place of a 0 or a
// "nothing yet" message when the database read behind it failed.

import { unstable_rethrow } from 'next/navigation'

export const LOAD_ERROR_TEXT = 'Couldn’t load this. Please refresh.'

type DbError = { message: string } | null

/**
 * The data from a Supabase read. Throws when the read failed, so the caller's
 * tryLoad (or the page) shows the error instead of treating it as no rows.
 */
export function dataOf<R extends { data: unknown; error: DbError }>(res: R, what = 'data'): NonNullable<R['data']> | null {
  if (res.error) throw new Error(`Could not load ${what}: ${res.error.message}`)
  return (res.data ?? null) as NonNullable<R['data']> | null
}

/**
 * Runs a loader and gives back its result, or null when it failed (a read
 * error, or anything else it threw). Next's own signals (redirect, notFound,
 * dynamic rendering) are passed on untouched.
 */
export async function tryLoad<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load()
  } catch (e) {
    unstable_rethrow(e)
    console.error('[load-error]', e instanceof Error ? e.message : e)
    return null
  }
}
