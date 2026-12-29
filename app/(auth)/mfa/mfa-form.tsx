'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { recordMfaEnrolledAction } from '@/actions/mfa'
import { logoutAction } from '@/actions/auth'
import { safeNextPath } from '@/lib/auth/safe-next'
import { Icon } from '@/components/hmm/ui'
import { AI, Badge, ButtonLabel, FieldBox, HEADING, INPUT, INTRO, LABEL, LINK, Notice, PRIMARY } from '@/components/auth/auth-ui'

// Review Finding 8. Uses Supabase's own MFA (TOTP) API in the browser: the
// factor's secret is created and checked by Supabase, never by this app's
// server, and nothing about it is logged.

type Mode =
  | { kind: 'loading' }
  | { kind: 'enrol'; factorId: string; qrCode: string; secret: string }
  | { kind: 'verify'; factorId: string }
  | { kind: 'failed' }

export function MfaForm() {
  const router = useRouter()
  const next = safeNextPath(useSearchParams().get('next'), '/super-admin')
  const [mode, setMode] = useState<Mode>({ kind: 'loading' })
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  useEffect(() => {
    let active = true
    const supabase = createClient()
    ;(async () => {
      const { data, error: listError } = await supabase.auth.mfa.listFactors()
      if (!active) return
      if (listError) return setMode({ kind: 'failed' })
      const verified = data.totp.find(f => f.status === 'verified')
      if (verified) return setMode({ kind: 'verify', factorId: verified.id })

      // First time: remove any half-finished set-up, then start a new one.
      for (const f of data.all.filter(f => f.factor_type === 'totp' && f.status !== 'verified')) {
        await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data: enrolled, error: enrolError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `Authenticator app (${new Date().toISOString().slice(0, 10)})`,
      })
      if (!active) return
      if (enrolError || !enrolled) return setMode({ kind: 'failed' })
      setMode({ kind: 'enrol', factorId: enrolled.id, qrCode: enrolled.totp.qr_code, secret: enrolled.totp.secret })
    })()
    return () => { active = false }
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode.kind !== 'enrol' && mode.kind !== 'verify') return
    setError(null)
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from your authenticator app.')
    setIsPending(true)
    const { error: verifyError } = await createClient().auth.mfa.challengeAndVerify({ factorId: mode.factorId, code })
    if (verifyError) {
      setIsPending(false)
      setCode('')
      return setError('That code didn’t work. Codes change every 30 seconds — check the time on your phone is set automatically, then try the newest code.')
    }
    if (mode.kind === 'enrol') await recordMfaEnrolledAction()
    router.replace(next)
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-3.5">
      <Badge><Icon className="h-6 w-6">{AI.shield}</Icon></Badge>
      <h1 className={HEADING}>{mode.kind === 'enrol' ? 'Set up two-step verification' : 'Two-step verification'}</h1>
      <p className={INTRO}>
        {mode.kind === 'enrol'
          ? 'Super Admin accounts need a code from an authenticator app (for example Google Authenticator or Microsoft Authenticator) as well as your password.'
          : 'Enter the 6-digit code from your authenticator app.'}
      </p>

      {mode.kind === 'loading' && <p className="text-center text-[13.5px] text-hmm-ink-2" role="status">Loading…</p>}

      {mode.kind === 'failed' && (
        <Notice tone="err" alert>Two-step verification couldn’t be started. Please refresh the page or sign in again.</Notice>
      )}

      {mode.kind === 'enrol' && (
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-[14px] leading-[1.5] text-hmm-ink">
          <li>Open your authenticator app and add a new account.</li>
          <li>
            Scan this QR code:
            {/* Always black on white, so phones can read it in dark mode too. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mode.qrCode} alt="QR code to scan with your authenticator app" className="mt-2 h-44 w-44 rounded-xl border border-hmm-line bg-white p-2" />
            <span className="mt-2 block text-[13px] text-hmm-ink-2">
              Can’t scan it? Enter this key in the app instead:{' '}
              <code className="break-all rounded bg-hmm-subtle px-1.5 py-0.5 font-mono text-[13px] text-hmm-ink">{mode.secret}</code>
            </span>
          </li>
          <li>Enter the 6-digit code the app shows.</li>
        </ol>
      )}

      {(mode.kind === 'enrol' || mode.kind === 'verify') && (
        <form onSubmit={submit} className="flex flex-col gap-3.5" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="mfa-code" className={LABEL}>6-digit code</label>
            <FieldBox icon={AI.key}>
              <input
                id="mfa-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                aria-invalid={!!error}
                aria-describedby={error ? 'mfa-error' : undefined}
                className={`${INPUT} tracking-[0.3em]`}
              />
            </FieldBox>
            {error && <p id="mfa-error" role="alert" className="text-[13px] text-hmm-err">{error}</p>}
          </div>
          <button type="submit" disabled={isPending} className={PRIMARY}>
            <ButtonLabel busy={isPending}>{isPending ? 'Checking…' : mode.kind === 'enrol' ? 'Turn on two-step verification' : 'Verify'}</ButtonLabel>
          </button>
        </form>
      )}

      {mode.kind === 'verify' && (
        <p className="text-[13px] leading-normal text-hmm-ink-2">Lost access to your authenticator app? Ask the person who manages the HMM Supabase project to reset your two-step verification, then sign in again to set it up on your new phone.</p>
      )}
      <form action={logoutAction} className="text-center">
        <button type="submit" className={`cursor-pointer ${LINK}`}>Sign out</button>
      </form>
    </div>
  )
}
