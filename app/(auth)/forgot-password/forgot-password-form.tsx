'use client'

import { useActionState, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { forgotPasswordAction } from '@/actions/auth'
import { FORGOT_PASSWORD_PATH, LOGIN_PATH, type Portal } from '@/lib/portals'
import { Icon } from '@/components/hmm/ui'
import { LINK_PROBLEM_MESSAGE, linkProblemFrom, resetSentCopy } from '@/components/auth/auth-copy'
import { lookForPortal } from '@/components/auth/auth-look'
import { AUTH_UI } from '@/components/auth/auth-looks'
import { AI, ButtonLabel } from '@/components/auth/auth-ui'

const expiryNote = 'The reset link expires in 15 minutes. Check your spam folder if it doesn\'t arrive within a few minutes.'

// Shared by both portals (/forgot-password for Super Admins,
// /champion/forgot-password for Champions) — the hidden "portal" field tells
// forgotPasswordAction which role this page is allowed to email.
function ForgotPasswordFormInner({ portal }: { portal: Portal }) {
  const look = lookForPortal(portal)
  const champion = look === 'champion'
  const ui = AUTH_UI[look]
  const [state, formAction, isPending] = useActionState(forgotPasswordAction, null)
  const searchParams = useSearchParams()
  const linkProblem = linkProblemFrom(searchParams.get('error'), searchParams.get('reason'))

  // Above the form on the Super Admin page, below it in the Champion design.
  const back = champion ? (
    <Link href={LOGIN_PATH[portal]} className={`self-center ${ui.LINK}`}><span aria-hidden="true">← </span>Back to sign in</Link>
  ) : (
    <Link href={LOGIN_PATH[portal]} className={`inline-flex items-center gap-1.5 self-start ${ui.LINK}`}>
      <Icon className="h-[15px] w-[15px]">{AI.back}</Icon>
      Back to sign in
    </Link>
  )

  if (state?.sent) {
    const sent = resetSentCopy(portal)
    return (
      <div className={`flex flex-col ${champion ? 'gap-[11px]' : 'gap-3.5'}`}>
        {!champion && back}
        <ui.ResultView
          tone="ok"
          badge={champion ? <Icon className="h-6 w-6">{AI.mail}</Icon> : undefined}
          title="Check your email"
          body={sent.body}
        />
        <p className={ui.INTRO}>
          {sent.otherQuestion} <Link href={FORGOT_PASSWORD_PATH[sent.other]} className={ui.LINK}>{sent.otherLink}</Link>
        </p>
        {champion && back}
      </div>
    )
  }

  return (
    <div className={`flex flex-col ${champion ? 'gap-[11px]' : 'gap-3.5'}`}>
      {!champion && back}
      <ui.Badge><Icon className="h-6 w-6">{champion ? AI.lock : AI.key}</Icon></ui.Badge>
      <h1 className={ui.HEADING}>Forgot password</h1>
      <p className={ui.INTRO}>Enter your registered email and we&apos;ll send a link to reset your password.</p>

      {linkProblem && <ui.Notice tone="err" alert>{LINK_PROBLEM_MESSAGE[linkProblem]}</ui.Notice>}
      {state?.error && <ui.Notice tone="err" alert>{state.error}</ui.Notice>}

      <form action={formAction} className={`flex flex-col ${champion ? 'gap-[11px]' : 'gap-3.5'}`}>
        <input type="hidden" name="portal" value={portal} />
        <div className={`flex flex-col ${champion ? 'gap-[7px]' : 'gap-1.5'}`}>
          <label htmlFor="email" className={ui.LABEL}>Email</label>
          <ui.FieldBox icon={AI.mail}>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              placeholder="you@healingmindsmatter.org"
              className={ui.INPUT}
            />
          </ui.FieldBox>
        </div>

        <button type="submit" disabled={isPending} className={ui.PRIMARY}>
          <ButtonLabel busy={isPending}>{isPending ? 'Sending…' : 'Send reset link'}</ButtonLabel>
        </button>
      </form>

      {champion ? (
        <p className="text-center text-[12.5px] leading-normal text-hmm-muted">{expiryNote}</p>
      ) : (
        <ui.Notice tone="info">{expiryNote}</ui.Notice>
      )}
      {champion && back}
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
