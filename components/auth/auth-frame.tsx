import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { supportEmail } from '@/lib/help/support'
import { THEME_COOKIE, themeFromCookie } from '@/lib/theme'
import { AuthShell } from './auth-shell'

/** The two-panel page around every sign-in, password and email-confirmation screen. */
export async function AuthFrame({ children }: { children: ReactNode }) {
  const theme = themeFromCookie((await cookies()).get(THEME_COOKIE)?.value)
  return <AuthShell initialTheme={theme} supportEmail={supportEmail()}>{children}</AuthShell>
}
