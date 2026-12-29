'use client'

// HMM-638: shown in both Change password sheets (Super Admin and Champion
// profile) when this sign-in is too old to change the password. The only fix
// is a fresh sign-in, so the sheet offers a Sign out button.

import { useTransition } from 'react'
import { logoutAction } from '@/actions/auth'
import { HI, Icon } from '@/components/hmm/ui'
import { PASSWORD_REAUTH_MESSAGE } from '@/lib/password-reauth'

export function PasswordReauthNotice() {
  return (
    <p role="alert" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] leading-[1.5] text-hmm-ink">
      <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon>
      <span>{PASSWORD_REAUTH_MESSAGE}</span>
    </p>
  )
}

export function SignOutButton({ className }: { className: string }) {
  const [pending, startTransition] = useTransition()
  return (
    <button type="button" disabled={pending} onClick={() => startTransition(() => logoutAction())} className={className}>
      {pending ? 'Signing out…' : 'Sign out'}
    </button>
  )
}
