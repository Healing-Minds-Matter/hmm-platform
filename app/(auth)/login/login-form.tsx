'use client'

import { useActionState, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { loginAction } from '@/actions/auth'
import { FORGOT_PASSWORD_PATH } from '@/lib/portals'
import { HI, Icon } from '@/components/hmm/ui'
import { GREETINGS, portalChip } from '@/components/auth/auth-copy'
import { AI, ButtonLabel, EyeButton, FieldBox, INPUT, LABEL, LINK, Notice, PRIMARY } from '@/components/auth/auth-ui'

export function LoginForm({ portal }: { portal: 'super_admin' | 'champion' }) {
  const [state, formAction, isPending] = useActionState(loginAction, null)
  const [showPassword, setShowPassword] = useState(false)
  const searchParams = useSearchParams()
  const resetSuccess = searchParams.get('reset') === 'success'
  const errorParam = searchParams.get('error')
  const sessionExpired = errorParam === 'session_expired'
  const forcedLogoutMessage =
    errorParam === 'club_inactive' ? 'Your club is currently inactive. Please contact your administrator.' :
    errorParam === 'account_inactive' ? 'Your account has been deactivated. Please contact an administrator.' :
    null

  const hasBanner = resetSuccess || sessionExpired || forcedLogoutMessage || state?.error

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col items-center gap-1 text-center">
        <Image
          src="/logo-mark.png"
          alt="Healing Minds Matter"
          width={56}
          height={56}
          priority
          className="h-14 w-14 rounded-2xl shadow-[0_14px_30px_-12px_rgba(244,172,30,.7)]"
        />
        {/* Screen readers hear what the page is for; the greeting is decoration. */}
        <h1 className="sr-only">Login</h1>
        <p className="mt-2 text-[28px] font-bold leading-[1.1] tracking-[-0.01em]">Welcome</p>
        <p className="text-[14.5px] font-semibold leading-[1.3] text-hmm-ink-2">
          {GREETINGS.map((g, i) => (
            <span key={g.lang}>{i > 0 && ' · '}<span lang={g.lang}>{g.text}</span></span>
          ))}
        </p>
        <p className="mt-1.5 rounded-full bg-hmm-subtle px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-hmm-ink-2">
          {portalChip(portal)}
        </p>
      </div>

      {hasBanner && (
        <div className="flex flex-col gap-2.5">
          {resetSuccess && <Notice tone="ok">Password reset successfully. Please sign in with your new password.</Notice>}
          {sessionExpired && <Notice tone="warn">Your session expired due to inactivity. Please sign in again.</Notice>}
          {forcedLogoutMessage && <Notice tone="err">{forcedLogoutMessage}</Notice>}
          {state?.error && <Notice tone="err" alert>{state.error}</Notice>}
        </div>
      )}

      <form action={formAction} className="flex flex-col gap-3">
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

        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className={LABEL}>Password</label>
          <FieldBox icon={AI.lock}>
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              placeholder="Enter your password"
              className={`${INPUT} pr-12!`}
            />
            <EyeButton shown={showPassword} onToggle={() => setShowPassword(v => !v)} />
          </FieldBox>
        </div>

        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-3">
          {/* Champions only: Super Admins always get the normal session limits (HMM-494). */}
          {portal === 'champion' && (
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13.5px] text-hmm-ink-2">
              <span className="relative grid h-5 w-5 flex-none place-items-center">
                <input
                  type="checkbox"
                  name="keep_signed_in"
                  className="peer absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none rounded-md border-[1.5px] border-hmm-muted outline-none checked:border-hmm-amber checked:bg-hmm-amber focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
                />
                <Icon className="pointer-events-none relative h-3.5 w-3.5 text-hmm-on-amber opacity-0 peer-checked:opacity-100">{HI.check}</Icon>
              </span>
              Keep me signed in
            </label>
          )}
          <Link href={FORGOT_PASSWORD_PATH[portal]} className={`ml-auto ${LINK}`}>Forgot password?</Link>
        </div>

        <button type="submit" disabled={isPending} className={`mt-2 ${PRIMARY}`}>
          <ButtonLabel busy={isPending}>{isPending ? 'Signing in…' : 'Sign in'}</ButtonLabel>
        </button>
      </form>

      <div aria-hidden="true" className="flex items-center gap-3 text-[11px] font-semibold tracking-[0.1em] text-hmm-ink-2 before:h-px before:flex-1 before:bg-hmm-line-strong after:h-px after:flex-1 after:bg-hmm-line-strong">OR</div>
      <p className="flex items-center gap-3.5 rounded-[14px] bg-hmm-subtle px-4 py-3 text-[13.5px] text-hmm-ink-2">
        <Icon className="h-5 w-5 flex-none text-hmm-teal">{AI.phone}</Icon>
        <span><b className="font-semibold text-hmm-ink">Gatekeeper?</b> Sign in with the Healing Minds Matter mobile app.</span>
      </p>
    </div>
  )
}
