import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { signInTooOldForPasswordChange, signedInAtFromAccessToken } from '@/lib/session-policy'

/**
 * HMM-638: whether this sign-in is already too old to change the password,
 * so the Change password sheet can say so before anything is typed.
 */
export async function passwordChangeNeedsFreshSignIn(supabase: Pick<SupabaseClient, 'auth'>, now = Date.now()): Promise<boolean> {
  const { data: { session } } = await supabase.auth.getSession()
  return signInTooOldForPasswordChange(now, signedInAtFromAccessToken(session?.access_token))
}
