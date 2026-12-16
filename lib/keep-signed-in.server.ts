import 'server-only'
import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'
import { KEEP_SIGNED_IN_COOKIE, isKeptSignIn, signedInAtFromAccessToken } from '@/lib/session-policy'

/**
 * When the current sign-in happened, and whether "Keep me signed in" applies
 * to it, for the dashboard layout and server actions. middleware.ts applies
 * the same rule (isKeptSignIn) to its own request cookies.
 */
export async function currentSignIn(supabase: Pick<SupabaseClient, 'auth'>, role: string | null | undefined) {
  const { data: { session } } = await supabase.auth.getSession()
  const accessToken = session?.access_token
  return {
    signedInAt: signedInAtFromAccessToken(accessToken),
    keepSignedIn: isKeptSignIn((await cookies()).get(KEEP_SIGNED_IN_COOKIE)?.value, accessToken, role),
  }
}
