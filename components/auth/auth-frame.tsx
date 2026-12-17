import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { supportEmail } from '@/lib/help/support'
import { THEME_COOKIE, themeFromCookie } from '@/lib/theme'
import type { AuthLook } from './auth-look'
import { AuthShell } from './auth-shell'

/** The two-panel page around every sign-in, password and email-confirmation screen. */
export async function AuthFrame({ look = 'default', children }: { look?: AuthLook; children: ReactNode }) {
  const theme = themeFromCookie((await cookies()).get(THEME_COOKIE)?.value)
  return <AuthShell look={look} initialTheme={theme} supportEmail={supportEmail()}>{children}</AuthShell>
}
