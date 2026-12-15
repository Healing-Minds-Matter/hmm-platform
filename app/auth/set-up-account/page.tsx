import Link from 'next/link'
import { ResetPasswordForm } from '@/app/(auth)/reset-password/reset-password-form'
import { AuthFrame } from '@/components/auth/auth-frame'
import { PRIMARY, ResultView } from '@/components/auth/auth-ui'
import { setUpAccountAction } from '@/actions/account-setup'
import { peekAccountSetupInvite } from '@/lib/account-setup.server'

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

  let content: React.ReactNode
  if (status === 'done') {
    const loginPath = target === 'champion' ? '/champion/login' : target === 'super_admin' ? '/login' : null
    content = (
      <ResultView
        tone="ok"
        title="Your password is set"
        body={loginPath
          ? 'You can now sign in with your email address and new password.'
          : 'Open the Healing Minds Matter app and sign in with your email address and new password.'}
      >
        {loginPath && <Link href={loginPath} className={`mt-1.5 ${PRIMARY}`}>Go to sign in</Link>}
      </ResultView>
    )
  } else {
    const invite = typeof token === 'string' && status !== 'invalid' ? await peekAccountSetupInvite(token) : null
    content = invite
      ? (
        <ResetPasswordForm
          email={invite.email}
          action={setUpAccountAction}
          token={token}
          heading="Set your password"
          intro="Choose a strong password for your Healing Minds Matter account."
          accountLabel="Setting a password for"
          submitLabel="Set password"
        />
      )
      : (
        <ResultView
          tone="err"
          title="Link invalid or expired"
          body="This link is invalid, has expired, has been replaced by a newer one, or has already been used. To get a new link, use “Forgot password?” on the sign-in screen, or ask your Club Champion or administrator."
        />
      )
  }

  return <AuthFrame>{content}</AuthFrame>
}
