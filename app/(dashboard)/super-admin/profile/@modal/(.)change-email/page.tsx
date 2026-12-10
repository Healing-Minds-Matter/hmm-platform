import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { ChangeEmailSheet } from '../../change-email-sheet'

export const metadata = { title: 'Change Sign-in Email — HMM Super Admin' }

// Change sign-in email opened from the Profile page: a side sheet over it.
export default async function InterceptedChangeEmailPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) redirect(await loginPath())

  return <ChangeEmailSheet currentEmail={user.email} pendingEmail={user.new_email ?? null} />
}
