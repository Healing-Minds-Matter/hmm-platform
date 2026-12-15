'use client'

import { useActionState, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { forgotPasswordAction } from '@/actions/auth'
import { LOGIN_PATH, type Portal } from '@/lib/portals'
import { Icon } from '@/components/hmm/ui'
import { AI, Badge, ButtonLabel, FieldBox, HEADING, INPUT, INTRO, LABEL, LINK, Notice, PRIMARY, ResultView } from '@/components/auth/auth-ui'

// Shared by both portals (/forgot-password for Super Admins,
// /champion/forgot-password for Champions) — the hidden "portal" field tells
// forgotPasswordAction which role this page is allowed to email.
function ForgotPasswordFormInner({ portal }: { portal: Portal }) {
  const [state, formAction, isPending] = useActionState(forgotPasswordAction, null)
  const searchParams = useSearchParams()
  const linkExpired = searchParams.get('error') === 'link_expired'

  const back = (
    <Link href={LOGIN_PATH[portal]} className={`inline-flex items-center gap-1.5 self-start ${LINK}`}>
      <Icon className="h-[15px] w-[15px]">{AI.back}</Icon>
      Back to sign in
    </Link>
  )

  if (state?.sent) {
    return (
      <div className="flex flex-col gap-3.5">
        {back}
        <ResultView
          tone="ok"
          title="Check your email"
          body="If an account exists, we’ve sent a link. Please check your inbox and follow the instructions."
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3.5">
      {back}
      <Badge><Icon className="h-6 w-6">{AI.key}</Icon></Badge>
      <h1 className={HEADING}>Forgot password</h1>
      <p className={INTRO}>Enter your registered email and we&apos;ll send a link to reset your password.</p>

      {linkExpired && <Notice tone="err" alert>Your reset link has expired or has already been used. Please request a new one.</Notice>}
      {state?.error && <Notice tone="err" alert>{state.error}</Notice>}

      <form action={formAction} className="flex flex-col gap-3.5">
        <input type="hidden" name="portal" value={portal} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className={LABEL}>Email</label>
          <FieldBox icon={AI.mail}>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              placeholder="you@healingmindsmatter.org"
              className={INPUT}
            />
          </FieldBox>
        </div>

        <button type="submit" disabled={isPending} className={PRIMARY}>
          <ButtonLabel busy={isPending}>{isPending ? 'Sending…' : 'Send reset link'}</ButtonLabel>
        </button>
      </form>

      <Notice tone="info">
        The reset link expires in 15 minutes. Check your spam folder if it doesn&apos;t arrive
        within a few minutes.
      </Notice>
    </div>
  )
}

export function ForgotPasswordForm({ portal }: { portal: Portal }) {
  return (
    <Suspense>
      <ForgotPasswordFormInner portal={portal} />
    </Suspense>
  )
}
