'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { resetPasswordAction } from '@/actions/auth'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { PASSWORD_MIN_LENGTH, checkPasswordRules } from '@/lib/password-validation'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { HI, Icon } from '@/components/hmm/ui'
import type { AuthLook } from '@/components/auth/auth-look'
import { AUTH_UI } from '@/components/auth/auth-looks'
import { PasswordRulesLive } from '@/components/password-rules-live'
import { AI, ButtonLabel } from '@/components/auth/auth-ui'
import c from '@/components/auth/champion-auth.module.css'

type RuleKey = 'minLength' | 'case' | 'hasNumber' | 'hasSpecial'

const RULES: { key: RuleKey; label: string }[] = [
  { key: 'minLength', label: `${PASSWORD_MIN_LENGTH}+ characters` },
  { key: 'case',     label: 'Upper & lowercase' },
  { key: 'hasNumber', label: 'One number' },
  { key: 'hasSpecial', label: 'One symbol' },
]

function getRuleChecks(password: string): Record<RuleKey, boolean> {
  const r = checkPasswordRules(password)
  return {
    minLength:  r.minLength,
    case:       r.hasUppercase && r.hasLowercase,
    hasNumber:  r.hasNumber,
    hasSpecial: r.hasSpecial,
  }
}

function strengthLevel(checks: Record<RuleKey, boolean>): { segs: number; label: string } {
  const n = Object.values(checks).filter(Boolean).length
  if (n <= 1) return { segs: 0, label: '' }
  if (n === 2) return { segs: 1, label: 'Weak' }
  if (n === 3) return { segs: 2, label: 'Medium' }
  return { segs: 3, label: 'Strong' }
}

// 16px text: anything smaller makes iPhones zoom the page when the box is tapped.
const BOX = 'h-12 w-full rounded-[14px] border border-hmm-line-strong bg-transparent pl-[42px] pr-12 text-[16px] text-hmm-ink outline-none transition-colors placeholder:text-hmm-placeholder focus:border-hmm-amber focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus aria-invalid:border-hmm-err aria-invalid:bg-hmm-err-soft'

type PasswordFormAction = typeof resetPasswordAction

// Also used for a set-password link (Review Finding 2, /auth/set-up-account):
// same fields and rules, different wording, and the link token sent along.
export function ResetPasswordForm({
  look = 'default',
  email,
  loginPath,
  action = resetPasswordAction,
  token,
  heading = 'Reset password',
  intro = 'Choose a strong password for your account.',
  accountLabel = 'Resetting password for',
  submitLabel = 'Update password',
}: {
  look?: AuthLook
  email: string
  /** Shown as "Back to sign in" when set. */
  loginPath?: string
  action?: PasswordFormAction
  token?: string
  heading?: string
  intro?: string
  accountLabel?: string
  submitLabel?: string
}) {
  const champion = look === 'champion'
  const ui = AUTH_UI[look]
  const [state, formAction, isPending] = useActionState(action, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  // Submitted without React's automatic reset, so a refused save keeps what was typed.
  const submit = useSubmitWithoutReset(formAction)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const checks = getRuleChecks(password)
  const { segs, label } = strengthLevel(checks)

  return (
    <div className={`flex flex-col ${champion ? 'gap-[11px]' : 'gap-3.5'}`}>
      <ui.Badge><Icon className="h-6 w-6">{champion ? AI.key : AI.lock}</Icon></ui.Badge>
      <h1 className={ui.HEADING}>{heading}</h1>
      <p className={ui.INTRO}>{intro}</p>
      {/* Makes it obvious which account this link belongs to — a reset link
          signs the browser in as that account, whoever was signed in before. */}
      <p className={`rounded-xl bg-hmm-subtle px-3.5 ${champion ? 'border border-hmm-line py-2.5 text-[13px] leading-normal' : 'py-3 text-center text-[13.5px]'} text-hmm-ink-2`}>
        {accountLabel} <span className={`${champion ? 'font-bold' : 'inline-block max-w-full font-semibold'} text-hmm-ink wrap-anywhere`}>{email}</span>
      </p>

      {formLevelError(state) && <ui.Notice tone="err" alert>{formLevelError(state)}</ui.Notice>}

      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className={`flex flex-col ${champion ? 'gap-[11px]' : 'gap-3.5'}`}>
      <FormErrorsProvider value={fe}>
        {token && <input type="hidden" name="token" value={token} />}
        {/* New password */}
        <div>
          <label htmlFor="password" className={`${champion ? 'mb-[7px]' : 'mb-1.5'} block ${ui.LABEL}`}>New password</label>
          <ui.FieldBox icon={AI.lock}>
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••••"
              className={champion ? ui.INPUT : BOX}
            />
            <ui.EyeButton shown={showPassword} onToggle={() => setShowPassword(v => !v)} />
          </ui.FieldBox>
          <FieldError name="password" className={`whitespace-pre-line text-hmm-err!${champion ? ' mt-[7px]! text-[12.5px]! font-normal! leading-normal!' : ''}`} />

          {/* Strength bar */}
          {password.length > 0 && (
            <div className={`flex items-center gap-2 ${champion ? 'mt-[11px]' : 'mt-2.5'}`}>
              <div className="flex flex-1 gap-1.5">
                {[1, 2, 3].map(i => (
                  <div key={i} className={`${champion ? 'h-[5px]' : 'h-1.5'} flex-1 rounded-full transition-colors ${i <= segs ? 'bg-hmm-amber' : 'bg-hmm-line-strong'}`} />
                ))}
              </div>
              {label && <span className={champion ? 'text-[12.5px] font-bold leading-none text-hmm-ink-2' : 'text-xs font-semibold text-hmm-amber-ink'}>{label}</span>}
            </div>
          )}
        </div>

        {/* Password requirements: shown from the start, between New and
            Confirm (Fix J part 2), the same as on Change Password. Each rule
            ticks as the new password meets it. */}
        <div>
          <h2 className="mb-2 font-[family-name:var(--font-inter)]! text-[12px] font-semibold! tracking-normal! text-hmm-ink-2">Password requirements</h2>
          <PasswordRulesLive password={password} rules={RULES.map(r => ({ label: r.label, ok: checks[r.key] }))} />
          <ul className="grid grid-cols-1 gap-x-3 gap-y-1.5 min-[380px]:grid-cols-2">
            {RULES.map(r => (
              <li key={r.key} className={`flex items-center ${champion ? 'gap-[7px] leading-normal' : 'gap-2'} text-[12.5px] ${checks[r.key] ? 'text-hmm-ink' : champion ? 'text-hmm-muted' : 'text-hmm-ink-2'}`}>
                <span
                  aria-hidden="true"
                  className={`grid h-4 w-4 flex-none place-items-center rounded-full border-[1.5px] ${champion ? (checks[r.key] ? c.ruleMet : 'border-hmm-line-strong') : checks[r.key] ? 'border-hmm-amber bg-hmm-amber text-hmm-on-amber' : 'border-hmm-muted'}`}
                >
                  {checks[r.key] && <Icon className="h-2.5 w-2.5">{HI.check}</Icon>}
                </span>
                {r.label}
                <span className="sr-only">{checks[r.key] ? ' (met)' : ' (not yet)'}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Confirm password */}
        <div>
          <label htmlFor="confirm" className={`${champion ? 'mb-[7px]' : 'mb-1.5'} block ${ui.LABEL}`}>Confirm new password</label>
          <ui.FieldBox icon={AI.lock}>
            <input
              id="confirm"
              name="confirm"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              required
              placeholder="••••••••••"
              className={champion ? ui.INPUT : BOX}
            />
            <ui.EyeButton shown={showConfirm} onToggle={() => setShowConfirm(v => !v)} />
          </ui.FieldBox>
          <FieldError name="confirm" className={`text-hmm-err!${champion ? ' mt-[7px]! text-[12.5px]! font-normal! leading-normal!' : ''}`} />
        </div>

        <button type="submit" disabled={isPending} className={ui.PRIMARY}>
          <ButtonLabel busy={isPending}>{isPending ? 'Saving…' : submitLabel}</ButtonLabel>
        </button>
      </FormErrorsProvider>
      </form>

      {loginPath && (
        <p className="text-center text-[13px] text-hmm-ink-2">
          Remembered it?{' '}
          <Link href={loginPath} className={ui.LINK}>Back to sign in</Link>
        </p>
      )}
    </div>
  )
}
