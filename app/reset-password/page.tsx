import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { hasResetGrant, requestNewLinkPath } from '@/lib/password-reset-grant.server'
import { LOGIN_PATH, portalForRole } from '@/lib/portals'
import { ResetPasswordForm } from '@/app/(auth)/reset-password/reset-password-form'
import { AuthFrame } from '@/components/auth/auth-frame'
import { lookForPortal } from '@/components/auth/auth-look'

export const metadata = { title: 'Reset Password — HMM Platform' }

// Only reachable from a real reset-email link (see
// lib/password-reset-grant.server.ts). Typing /reset-password into a
// signed-in browser no longer offers a way to set a new password without
// the current one.
export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user || !(await hasResetGrant())) {
    // A signed-in user is bounced on to their own dashboard by middleware.
    redirect(await requestNewLinkPath())
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  const portal = portalForRole(profile?.role) ?? 'super_admin'

  // One address for both portals: each account sees its own portal's design.
  const look = lookForPortal(portal)
  return (
    <AuthFrame look={look}>
      <ResetPasswordForm look={look} email={user.email ?? ''} loginPath={LOGIN_PATH[portal]} />
    </AuthFrame>
  )
}
