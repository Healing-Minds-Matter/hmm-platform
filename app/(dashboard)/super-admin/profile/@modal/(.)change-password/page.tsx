import { createClient } from '@/lib/supabase/server'
import { passwordChangeNeedsFreshSignIn } from '@/lib/password-reauth.server'
import { ChangePasswordSheet } from '../../change-password-sheet'
import { passwordAgeText } from '../../profile-model'

export const metadata = { title: 'Change Password — HMM Super Admin' }

// Change password opened from the Profile page: a side sheet over it.
export default async function InterceptedChangePasswordPage() {
  const supabase = await createClient()
  // Review Finding 13f: only the date, never the history itself.
  const { data, error } = await supabase.rpc('my_password_changed_at')
  const needsFreshSignIn = await passwordChangeNeedsFreshSignIn(supabase)
  return <ChangePasswordSheet ageText={passwordAgeText(error ? undefined : ((data as string | null) ?? null))} needsFreshSignIn={needsFreshSignIn} />
}
