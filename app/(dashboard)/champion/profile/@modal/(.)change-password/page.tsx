import { createClient } from '@/lib/supabase/server'
import { passwordChangeNeedsFreshSignIn } from '@/lib/password-reauth.server'
import { ChangePasswordSheet } from '../../change-password-sheet'

export const metadata = { title: 'Change Password — HMM Champion' }

// Change password opened from the profile page: a side sheet over it.
export default async function InterceptedChampionChangePasswordPage() {
  const needsFreshSignIn = await passwordChangeNeedsFreshSignIn(await createClient())
  return <ChangePasswordSheet needsFreshSignIn={needsFreshSignIn} />
}
