'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { confirmEmailChangeAction } from '@/actions/auth'
import { Icon } from '@/components/hmm/ui'
import { AI, Badge, ButtonLabel, HEADING, INTRO, PRIMARY, ResultView } from '@/components/auth/auth-ui'

function Result({ title, body, tone, href, cta }: {
  title: string; body: string; tone: 'success' | 'info' | 'error'; href?: string; cta?: string
}) {
  return (
    <ResultView
      tone={tone === 'success' ? 'ok' : tone === 'error' ? 'err' : 'plain'}
      badge={tone === 'info' ? '1/2' : undefined}
      title={title}
      body={body}
    >
      {href && cta && <Link href={href} className={`mt-1.5 ${PRIMARY}`}>{cta}</Link>}
    </ResultView>
  )
}

export function ConfirmEmailChangeForm({ tokenHash }: { tokenHash: string | null }) {
  const [state, formAction, isPending] = useActionState(confirmEmailChangeAction, null)

  if (!tokenHash || state?.status === 'error') {
    return (
      <Result
        tone="error"
        title="Link invalid or expired"
        body="This confirmation link is invalid, has expired, or has already been used. Your sign-in email has not been changed by this link. You can start a new change from My Profile → Security & Sign-in."
        href="/login"
        cta="Go to sign in"
      />
    )
  }

  if (state?.status === 'partial') {
    return (
      <Result
        tone="info"
        title="One of two confirmations received"
        body="Now open the confirmation email sent to your other address and press Confirm there too. Your sign-in email changes only after both are confirmed."
      />
    )
  }

  if (state?.status === 'done') {
    return state.signedIn ? (
      <Result
        tone="success"
        title="Sign-in email changed"
        body="Both addresses are confirmed. Use your new email next time you sign in."
        href="/super-admin/profile"
        cta="Back to My Profile"
      />
    ) : (
      <Result
        tone="success"
        title="Sign-in email changed"
        body="Both addresses are confirmed. Sign in with your new email from now on."
        href="/login"
        cta="Go to sign in"
      />
    )
  }

  return (
    <div className="flex flex-col gap-3.5">
      <Badge><Icon className="h-6 w-6">{AI.mail}</Icon></Badge>
      <h1 className={HEADING}>Confirm email change</h1>
      <p className={INTRO}>
        Someone asked to change the sign-in email of a Healing Minds Matter Super Admin account, and this
        address was sent a confirmation. If that was you, press <span className="font-semibold text-hmm-ink">Confirm</span>.
        If it wasn&apos;t, just close this page — nothing will change.
      </p>
      <form action={formAction}>
        <input type="hidden" name="token_hash" value={tokenHash} />
        <button type="submit" disabled={isPending} className={PRIMARY}>
          <ButtonLabel busy={isPending}>{isPending ? 'Confirming…' : 'Confirm'}</ButtonLabel>
        </button>
      </form>
    </div>
  )
}
