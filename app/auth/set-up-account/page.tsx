import Link from 'next/link'
import { ResetPasswordForm } from '@/app/(auth)/reset-password/reset-password-form'
import { AuthFrame } from '@/components/auth/auth-frame'
import type { AuthLook } from '@/components/auth/auth-look'
import { AUTH_UI } from '@/components/auth/auth-looks'
import { setUpAccountAction } from '@/actions/account-setup'
import { ACCOUNT_SETUP_TTL_HOURS, peekAccountSetupInvite } from '@/lib/account-setup.server'
import { AUTH_TEXT, fill } from '@/lib/champion/text'

export const metadata = { title: 'Set Your Password — HMM Platform' }

// Review Finding 2: opened from the "Set your Healing Minds Matter password"
// email. Opening it changes nothing — only submitting a password does, so an
// email security scanner that opens links automatically can't use it up.
export default async function SetUpAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string; for?: string }>
}) {
  const { token, status, for: target } = await searchParams
  // These links only go to Champions and Gatekeepers, who share the Champion
  // design; a Super Admin would keep their own.
  const look: AuthLook = target === 'super_admin' ? 'default' : 'champion'
  const ui = AUTH_UI[look]

  let content: React.ReactNode
  if (status === 'done') {
    const loginPath = target === 'champion' ? '/champion/login' : target === 'super_admin' ? '/login' : null
    content = (
      <ui.ResultView
        tone="ok"
        title="Your password is set"
        body={loginPath
          ? 'You can now sign in with your email address and new password.'
          : 'Open the Healing Minds Matter app and sign in with your email address and new password.'}
      >
        {loginPath && <Link href={loginPath} className={look === 'champion' ? `self-center ${ui.LINK}` : `mt-1.5 ${ui.PRIMARY}`}>Go to sign in</Link>}
      </ui.ResultView>
    )
  } else {
    const invite = typeof token === 'string' && status !== 'invalid' ? await peekAccountSetupInvite(token) : null
    content = invite
      ? (
        <ResetPasswordForm
          look={look}
          email={invite.email}
          action={setUpAccountAction}
          token={token}
          heading="Set your password"
          intro={`Choose a strong password for your Healing Minds Matter account. ${fill(AUTH_TEXT.setupLinkNote, { hours: ACCOUNT_SETUP_TTL_HOURS })}`}
          accountLabel="Setting a password for"
          submitLabel="Set password"
        />
      )
      : (
        <ui.ResultView
          tone="err"
          title="Link invalid or expired"
          body="This link is invalid, has expired, has been replaced by a newer one, or has already been used. To get a new link, use “Forgot password?” on the sign-in screen, or ask your Club Champion or administrator."
        />
      )
  }

  return <AuthFrame look={look}>{content}</AuthFrame>
}
