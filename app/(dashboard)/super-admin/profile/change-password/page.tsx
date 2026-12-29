import { createClient } from '@/lib/supabase/server'
import { passwordChangeNeedsFreshSignIn } from '@/lib/password-reauth.server'
import { loadProfileScreen } from '../load-profile'
import { ProfileScreen } from '../profile-screen'
import { ChangePasswordSheet } from '../change-password-sheet'
import { passwordAgeText } from '../profile-model'

export const metadata = { title: 'Change Password — HMM Super Admin' }

// Opened straight from its URL (a refresh, a bookmark, or the old
// /settings/change-password link): the Profile page with the Change password
// sheet open on top. Closing goes to Profile.
export default async function ChangePasswordFallbackPage() {
  const data = await loadProfileScreen()
  const needsFreshSignIn = await passwordChangeNeedsFreshSignIn(await createClient())
  return (
    <>
      <ProfileScreen data={data} />
      <ChangePasswordSheet ageText={passwordAgeText(data.passwordChangedAt)} standalone needsFreshSignIn={needsFreshSignIn} />
    </>
  )
}
