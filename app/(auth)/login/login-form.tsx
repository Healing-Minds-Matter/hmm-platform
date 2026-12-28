'use client'

import { useActionState, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { loginAction } from '@/actions/auth'
import { FORGOT_PASSWORD_PATH, WRONG_PORTAL_ERROR, WRONG_PORTAL_MESSAGE } from '@/lib/portals'
import { HI, Icon } from '@/components/hmm/ui'
import { GREETINGS, portalChip } from '@/components/auth/auth-copy'
import { lookForPortal } from '@/components/auth/auth-look'
import { AUTH_UI } from '@/components/auth/auth-looks'
import { AI, ButtonLabel } from '@/components/auth/auth-ui'
import c from '@/components/auth/champion-auth.module.css'

const TICK = 'peer absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none rounded-md outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'

export function LoginForm({ portal }: { portal: 'super_admin' | 'champion' }) {
  const look = lookForPortal(portal)
  const champion = look === 'champion'
  const ui = AUTH_UI[look]
  const [state, formAction, isPending] = useActionState(loginAction, null)
  const [showPassword, setShowPassword] = useState(false)
  const searchParams = useSearchParams()
  const resetSuccess = searchParams.get('reset') === 'success'
  const errorParam = searchParams.get('error')
  const sessionExpired = errorParam === 'session_expired'
  const forcedLogoutMessage =
    errorParam === 'club_inactive' ? 'Your club is currently inactive. Please contact your administrator.' :
    errorParam === 'account_inactive' ? 'Your account has been deactivated. Please contact an administrator.' :
    errorParam === WRONG_PORTAL_ERROR[portal] ? WRONG_PORTAL_MESSAGE[portal] :
    null

  const hasBanner = resetSuccess || sessionExpired || forcedLogoutMessage || state?.error

  return (
    <div className={`flex flex-col ${champion ? 'gap-[11px]' : 'gap-3'}`}>
      <div className={`flex flex-col items-center ${champion ? (hasBanner ? 'gap-[3px] pb-0.5' : 'gap-[3px] pb-[13px]') : 'gap-1'} text-center`}>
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
        <p className={`${champion ? 'mt-2.5' : 'mt-2'} text-[28px] font-bold leading-[1.1] tracking-[-0.01em]`}>Welcome</p>
        <p className="text-[14.5px] font-semibold leading-[1.3] text-hmm-ink-2">
          {GREETINGS.map((g, i) => (
            <span key={g.lang}>{i > 0 && ' · '}<span lang={g.lang}>{g.text}</span></span>
          ))}
        </p>
        <p className={`${champion ? 'mt-2 leading-[normal]' : 'mt-1.5'} rounded-full bg-hmm-subtle px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-hmm-ink-2`}>
          {portalChip(portal)}
        </p>
      </div>

      {hasBanner && (
        <div className="flex flex-col gap-2.5">
          {resetSuccess && <ui.Notice tone="ok">Password reset successfully. Please sign in with your new password.</ui.Notice>}
          {sessionExpired && <ui.Notice tone="warn">Your session expired due to inactivity. Please sign in again.</ui.Notice>}
          {forcedLogoutMessage && <ui.Notice tone="err" alert>{forcedLogoutMessage}</ui.Notice>}
          {state?.error && <ui.Notice tone="err" alert>{state.error}</ui.Notice>}
        </div>
      )}

      <form action={formAction} className={`flex flex-col ${champion ? 'gap-[11px]' : 'gap-3'}`}>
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

        <div className={`flex flex-col ${champion ? 'gap-[7px]' : 'gap-1.5'}`}>
          <label htmlFor="password" className={ui.LABEL}>Password</label>
          <ui.FieldBox icon={AI.lock}>
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              placeholder="Enter your password"
              className={champion ? ui.INPUT : `${ui.INPUT} pr-12!`}
            />
            <ui.EyeButton shown={showPassword} onToggle={() => setShowPassword(v => !v)} />
          </ui.FieldBox>
        </div>

        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-3">
          {/* Champions only: Super Admins always get the normal session limits (HMM-494). */}
          {portal === 'champion' && (
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13.5px] font-medium text-hmm-ink-2">
              <span className="relative grid h-5 w-5 flex-none place-items-center">
                <input
                  type="checkbox"
                  name="keep_signed_in"
                  className={`${TICK} ${c.tick}`}
                />
                <Icon className={`pointer-events-none relative h-[13px] w-[13px] opacity-0 peer-checked:opacity-100 ${c.tickMark}`}>{HI.check}</Icon>
              </span>
              Keep me signed in
            </label>
          )}
          <Link href={FORGOT_PASSWORD_PATH[portal]} className={`ml-auto ${ui.LINK}`}>Forgot password?</Link>
        </div>

        <button type="submit" disabled={isPending} className={champion ? ui.PRIMARY : `mt-2 ${ui.PRIMARY}`}>
          <ButtonLabel busy={isPending}>{isPending ? 'Signing in…' : 'Sign in'}</ButtonLabel>
        </button>
      </form>

      <div aria-hidden="true" className={`flex items-center gap-3 text-[11px] font-semibold tracking-[0.1em] ${champion ? 'leading-[normal] text-hmm-muted before:h-px before:flex-1 before:bg-hmm-line after:h-px after:flex-1 after:bg-hmm-line' : 'text-hmm-ink-2 before:h-px before:flex-1 before:bg-hmm-line-strong after:h-px after:flex-1 after:bg-hmm-line-strong'}`}>OR</div>
      <p className={`flex items-center gap-3.5 rounded-[14px] bg-hmm-subtle px-4 ${champion ? 'py-[11px] leading-normal' : 'py-3'} text-[13.5px] text-hmm-ink-2`}>
        <Icon className="h-5 w-5 flex-none text-hmm-teal">{AI.phone}</Icon>
        <span><b className={champion ? 'font-normal' : 'font-semibold text-hmm-ink'}>Gatekeeper?</b> Sign in with the Healing Minds Matter mobile app.</span>
      </p>
    </div>
  )
}
