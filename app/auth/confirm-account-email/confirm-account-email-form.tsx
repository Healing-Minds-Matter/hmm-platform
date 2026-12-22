'use client'

import { useActionState } from 'react'
import { confirmAccountEmailAction } from '@/actions/email-change'
import { Icon } from '@/components/hmm/ui'
import { AI, ButtonLabel } from '@/components/auth/auth-ui'
import { Badge, HEADING, INTRO, PRIMARY, ResultView } from '@/components/auth/champion-auth-ui'

export function ConfirmAccountEmailForm({ token }: { token: string | null }) {
  const [state, formAction, isPending] = useActionState(confirmAccountEmailAction, null)

  if (state?.status === 'done') {
    return <ResultView tone="ok" title="Email address confirmed" body="This is now the sign-in email for your Healing Minds Matter account. Use it next time you sign in." />
  }
  if (state?.status === 'taken') {
    return <ResultView tone="err" title="Email already in use" body="This address already belongs to another Healing Minds Matter account, so the change wasn't made. Please contact your administrator." />
  }
  if (state?.status === 'not_allowed') {
    return <ResultView tone="err" title="This change can’t be made" body="This account has been signed into since the change was requested, so only a Super Admin can change its sign-in email now. Your sign-in email has not been changed." />
  }
  if (state?.status === 'error') {
    return <ResultView tone="err" title="Something went wrong" body="The email couldn't be changed, and nothing was changed. This link still works, so please try again in a few minutes. If it keeps happening, ask your administrator to send a new link." />
  }
  if (!token || state?.status === 'invalid') {
    return <ResultView tone="err" title="Link invalid or expired" body="This link is invalid, has expired, has been replaced by a newer one, or has already been used. Your sign-in email has not been changed by it." />
  }

  return (
    <div className="flex flex-col gap-[11px]">
      <Badge><Icon className="h-6 w-6">{AI.mail}</Icon></Badge>
      <h1 className={HEADING}>Confirm your new sign-in email</h1>
      <p className={INTRO}>
        Your Healing Minds Matter administrator asked to make this address the sign-in email of your account. If you
        expected this, press Confirm. If not, just close this
        page — nothing will change.
      </p>
      <form action={formAction}>
        <input type="hidden" name="token" value={token} />
        <button type="submit" disabled={isPending} className={PRIMARY}>
          <ButtonLabel busy={isPending}>{isPending ? 'Confirming…' : 'Confirm'}</ButtonLabel>
        </button>
      </form>
    </div>
  )
}
