import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { SIDEBAR_COOKIE, THEME_COOKIE, sidebarCollapsedFromCookie, themeFromCookie } from '@/lib/theme'
import { createClient } from '@/lib/supabase/server'
import { DashboardClientLayout } from '@/components/dashboard-client-layout'
import { loadBell } from '@/lib/notifications.server'
import { currentSignIn } from '@/lib/keep-signed-in.server'
import { loginPath } from '@/lib/login-redirect.server'
import { fetchAccountStatus, inactiveLoginError } from '@/lib/auth/account-status'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role, is_active, deactivation_reason')
    .eq('id', user.id)
    .single()

  if (!profile?.is_active) {
    // Review Finding 6: the database hides the profile of a member of an
    // inactive club, so the reason comes from my_account_status().
    const status = await fetchAccountStatus(supabase)
    await supabase.auth.signOut()
    const reason = inactiveLoginError(status.ok ? status.status : null)
    redirect(`${await loginPath(profile?.role ?? (status.ok ? status.status?.role : undefined))}?error=${reason}`)
  }

  const bell = await loadBell(supabase, { id: user.id, role: profile.role })
  // For the session limits in the browser (lib/session-policy.ts).
  const { signedInAt, keepSignedIn } = await currentSignIn(supabase, profile.role)

  // Portal redesign: remembered choices, read here so the first render matches.
  const jar = await cookies()
  const theme = themeFromCookie(jar.get(THEME_COOKIE)?.value)
  const sidebarCollapsed = sidebarCollapsedFromCookie(jar.get(SIDEBAR_COOKIE)?.value)

  return (
    <DashboardClientLayout
      profile={profile}
      bell={bell}
      signedInAt={signedInAt}
      keepSignedIn={keepSignedIn}
      initialTheme={theme}
      initialSidebarCollapsed={sidebarCollapsed}
    >
      {children}
    </DashboardClientLayout>
  )
}
