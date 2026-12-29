import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { cameFromResetLink, hasResetGrant, requestNewLinkPath } from '@/lib/password-reset-grant.server'
import { LOGIN_PATH, portalForRole } from '@/lib/portals'
import { ResetPasswordForm } from '@/app/(auth)/reset-password/reset-password-form'
import { AuthFrame } from '@/components/auth/auth-frame'
import { lookForPortal } from '@/components/auth/auth-look'
import { AUTH_UI } from '@/components/auth/auth-looks'
import type { Portal } from '@/lib/portals'

const CHANGE_PASSWORD_PATH: Record<Portal, string> = {
  super_admin: '/super-admin/profile/change-password',
  champion: '/champion/profile/change-password',
}

export const metadata = { title: 'Reset Password — HMM Platform' }

// Only reachable from a real reset-email link (see
// lib/password-reset-grant.server.ts). Typing /reset-password into a
// signed-in browser no longer offers a way to set a new password without
// the current one.
export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect(await requestNewLinkPath())

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!(await hasResetGrant())) {
    // HMM-358 AC-b: a signed-in browser without an email link can't set a
    // password here. Super Admins and Champions are pointed to Change
    // password (which asks for the current one) instead of being bounced
    // to the dashboard with no word of why.
    // A session from a reset link whose 30 minutes ran out still needs a new link.
    const signedInPortal = portalForRole(profile?.role)
    if (!signedInPortal || (await cameFromResetLink())) redirect(await requestNewLinkPath())
    const look = lookForPortal(signedInPortal)
    const ui = AUTH_UI[look]
    return (
      <AuthFrame look={look}>
        <ui.ResultView
          tone="plain"
          title="You're already signed in"
          body="This page only works from a password reset email. To change your password while signed in, use Change password in My Profile. It asks for your current password."
        >
          <Link href={CHANGE_PASSWORD_PATH[signedInPortal]} className={ui.PRIMARY}>Change password</Link>
          <p className="text-center">
            <Link href={signedInPortal === 'champion' ? '/champion' : '/super-admin'} className={ui.LINK}>Back to dashboard</Link>
          </p>
        </ui.ResultView>
      </AuthFrame>
    )
  }
  const portal = portalForRole(profile?.role) ?? 'super_admin'

  // One address for both portals: each account sees its own portal's design.
  const look = lookForPortal(portal)
  return (
    <AuthFrame look={look}>
      <ResetPasswordForm look={look} email={user.email ?? ''} loginPath={LOGIN_PATH[portal]} />
    </AuthFrame>
  )
}
