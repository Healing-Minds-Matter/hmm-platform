import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { combineChunks, stringFromBase64URL } from '@supabase/ssr'
import { inactiveLoginError, type AccountStatus } from '@/lib/auth/account-status'

// HMM-566: deactivating someone (by hand, or by pausing their club) deletes
// all their sessions straight away (trigger trg_profiles_revoke_sessions,
// migration 20261112000001). Their next click therefore arrives with a
// sign-in cookie but no session, and would open the plain login page with no
// reason. This works out the reason from the old cookie, safely:
// - the access token's signature is checked with the project's public
//   signing key (getClaims, ES256), so only the real holder of that token
//   learns anything, and only about their own account;
// - the token may have expired (the session is gone, so it can't be
//   refreshed), but it must have been issued within the last 7 days, the
//   longest a sign-in can last ("Keep me signed in");
// - only "inactive" is ever reported; anything else, or any error, gives
//   null and the caller shows the plain login page as before.
// Used only by middleware.ts. No 'server-only' import (it can't be used in
// middleware); the service key is not a NEXT_PUBLIC_ variable, so it is
// never sent to the browser even if this file were imported there.

export const ENDED_SESSION_MAX_AGE_S = 7 * 24 * 60 * 60

type Cookie = { name: string; value: string }

const AUTH_COOKIE = /^(sb-[a-z0-9]+-auth-token)(?:\.\d+)?$/

/** The access token stored in the request's Supabase sign-in cookie, or null. */
export async function accessTokenFromCookies(cookies: Cookie[]): Promise<string | null> {
  const key = cookies.map(c => AUTH_COOKIE.exec(c.name)?.[1]).find(Boolean)
  if (!key) return null
  try {
    const raw = await combineChunks(key, name => cookies.find(c => c.name === name)?.value)
    if (!raw) return null
    const json = raw.startsWith('base64-') ? stringFromBase64URL(raw.slice('base64-'.length)) : raw
    const token = (JSON.parse(json) as { access_token?: unknown })?.access_token
    return typeof token === 'string' && token.length > 0 ? token : null
  } catch {
    return null
  }
}

type StatusRow = Pick<AccountStatus, 'is_active' | 'deactivation_reason'>

function adminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

/**
 * Why a sign-in that the browser still holds has ended: 'club_inactive' or
 * 'account_inactive' when the account was deactivated, otherwise null.
 */
export async function endedSessionReason(
  supabase: Pick<SupabaseClient, 'auth'>,
  cookies: Cookie[],
  opts: { now?: number; lookup?: (userId: string) => Promise<StatusRow | null> } = {}
): Promise<'club_inactive' | 'account_inactive' | null> {
  const token = await accessTokenFromCookies(cookies)
  if (!token) return null
  try {
    const { data, error } = await supabase.auth.getClaims(token, { allowExpired: true })
    const claims = data?.claims
    if (error || !claims?.sub || typeof claims.iat !== 'number') return null
    const nowS = Math.floor((opts.now ?? Date.now()) / 1000)
    if (nowS - claims.iat > ENDED_SESSION_MAX_AGE_S) return null
    const row = await (opts.lookup ?? lookupStatus)(claims.sub)
    if (!row || row.is_active !== false) return null
    return inactiveLoginError({ role: 'champion', must_change_password: false, ...row })
  } catch {
    return null
  }
}

async function lookupStatus(userId: string): Promise<StatusRow | null> {
  const admin = adminClient()
  if (!admin) return null
  const { data, error } = await admin
    .from('profiles')
    .select('is_active, deactivation_reason')
    .eq('id', userId)
    .maybeSingle()
  if (error || !data) return null
  return data as StatusRow
}
