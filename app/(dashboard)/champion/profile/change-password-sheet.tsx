'use client'

// Change password for Champions as a side sheet (Champion redesign 15): the
// live form (super-admin/profile/change-password-form.tsx, which the forced
// "Set Your Password" screen still uses) with the redesign's look. Same
// action and rules (changePasswordAction, Story 1.3): current password
// checked without saying which part failed, at least 12 characters with
// A–Z, a–z, 0–9 and a symbol (!@#$%^&*), not your name, email or a common
// password, not one of your last 5, other devices signed out. Same labels,
// messages; "Forgot current password?" emails a reset link to your own
// sign-in address after an in-sheet confirm, and you stay signed in
// (HMM-359). Update Password stays clickable so the server decides, as before.
//
// After a successful change: opened from the page, the sheet closes and the
// page refreshes so "Last changed" updates; opened straight from its URL, it
// shows the live "Password changed" message with "← Back to profile".

import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { changePasswordAction, sendOwnPasswordResetAction } from '@/actions/auth'
import { PasswordRulesLive } from '@/components/password-rules-live'
import { PASSWORD_MIN_LENGTH, checkPasswordRules } from '@/lib/password-validation'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { PasswordReauthNotice, SignOutButton } from '@/components/password-reauth-notice'
import { formLevelError } from '@/lib/form-errors'
import { SHEET_FORM, SheetBody, SheetFooter, SideSheet } from '@/components/hmm/side-sheet'
import { HI, Icon } from '@/components/hmm/ui'
import { passwordStrength } from './profile-model'
import { BOX, FIELD_ERROR, FIELD_LABEL, FOCUS_RING, PRIMARY, SECONDARY, TEXT_LINK } from './profile-ui'

export const PROFILE_PATH = '/champion/profile'

const LOCK = <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>
const SHIELD = <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>
const EYE = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
const EYE_OFF = <><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.3 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.3-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>

/** The live requirement wording. */
export const RULES = [
  { key: 'minLength', label: `Minimum ${PASSWORD_MIN_LENGTH} characters in length` },
  { key: 'hasUppercase', label: 'At least one uppercase letter (A-Z)' },
  { key: 'hasLowercase', label: 'At least one lowercase letter (a-z)' },
  { key: 'hasNumber', label: 'At least one numeric digit (0-9)' },
  { key: 'hasSpecial', label: 'At least one special symbol (!@#$%^&*)' },
] as const

const SEGMENT = ['bg-hmm-err', 'bg-hmm-warn', 'bg-hmm-amber', 'bg-hmm-teal']

function PasswordInput({ id, name, autoComplete, value, onChange, matched = false }: {
  id: string
  name: string
  autoComplete: 'current-password' | 'new-password'
  value: string
  onChange: (v: string) => void
  matched?: boolean
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        required
        autoComplete={autoComplete}
        value={value}
        onChange={e => onChange(e.target.value)}
        className={`${BOX} pr-11 text-[16px] ${matched ? 'border-hmm-ok!' : ''}`}
      />
      <button
        type="button"
        onClick={() => setVisible(v => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={id}
        className={`absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-hmm-muted hover:text-hmm-ink ${FOCUS_RING}`}
      >
        <Icon className="h-4 w-4">{visible ? EYE_OFF : EYE}</Icon>
      </button>
    </div>
  )
}

export function ChangePasswordSheet({ standalone = false, needsFreshSignIn = false }: {
  /** Opened straight from its URL rather than from the Profile page. */
  standalone?: boolean
  /** HMM-638: this sign-in is too old to change the password (known before submit). */
  needsFreshSignIn?: boolean
}) {
  const router = useRouter()
  const close = () => (standalone ? router.push(PROFILE_PATH, { scroll: false }) : router.back())
  const [state, formAction, isPending] = useActionState(changePasswordAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  // Submitted without React's automatic reset, so a refused save keeps what was typed.
  const submit = useSubmitWithoutReset(formAction)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const rules = checkPasswordRules(newPassword)
  const passed = Object.values(rules).filter(Boolean).length
  const tier = passwordStrength(passed)
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword

  // Opened from the page: refresh the page underneath ("Last changed"), then close.
  const [refreshing, startRefresh] = useTransition()
  const refreshed = useRef(false)
  useEffect(() => {
    if (!state?.success || standalone || refreshed.current) return
    refreshed.current = true
    startRefresh(() => router.refresh())
  }, [state, standalone, router])
  const closedAfterSave = useRef(false)
  useEffect(() => {
    if (refreshed.current && !refreshing && !closedAfterSave.current) {
      closedAfterSave.current = true
      router.back()
    }
  }, [refreshing, router])

  const [askForgot, setAskForgot] = useState(false)
  const [sending, setSending] = useState(false)
  const [forgotResult, setForgotResult] = useState<{ sent?: true; error?: string } | null>(null)
  function sendResetLink() {
    setSending(true)
    startTransition(async () => {
      setForgotResult(await sendOwnPasswordResetAction())
      setSending(false)
    })
  }

  const formError = formLevelError(state)

  if (state?.success && standalone) {
    return (
      <SideSheet title="Password changed" badge={LOCK} onClose={close}>
        <SheetBody>
          <p role="status" className="m-0 text-[13.5px] leading-[1.6] text-hmm-ink-2">
            Your password has been updated. If you did not make this change, please contact support immediately.
          </p>
        </SheetBody>
        <SheetFooter>
          <Link href={PROFILE_PATH} className={SECONDARY}>← Back to profile</Link>
        </SheetFooter>
      </SideSheet>
    )
  }

  // HMM-638: a fresh sign-in is needed first ("Keep me signed in" for over
  // 24 hours), known up front or from the save.
  if (needsFreshSignIn || state?.reauthRequired) {
    return (
      <SideSheet title="Change Account Password" badge={LOCK} onClose={close}>
        <SheetBody>
          <PasswordReauthNotice />
        </SheetBody>
        <SheetFooter>
          <button type="button" onClick={close} className={SECONDARY}>Cancel</button>
          <SignOutButton className={PRIMARY} />
        </SheetFooter>
      </SideSheet>
    )
  }

  return (
    <SideSheet
      title="Change Account Password"
      badge={LOCK}
      extra={<span className="block text-[12.5px] leading-[1.5] text-hmm-muted">Update your administrative login credentials to maintain data security across the Healing Minds Matter portal.</span>}
      onClose={close}
    >
      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className={SHEET_FORM} aria-busy={isPending}>
        <FormErrorsProvider value={fe}>
          <SheetBody>
            {formError && (
              <p role="alert" className="m-0 flex items-start gap-2.5 whitespace-pre-line rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
                <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{formError}</span>
              </p>
            )}

            <div className="grid gap-3.5 rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="currentPassword" className={FIELD_LABEL}>Current Password <span className="text-hmm-err">*</span></label>
                  <button type="button" onClick={() => setAskForgot(true)} aria-expanded={askForgot} aria-controls="cp-forgot" className={TEXT_LINK}>Forgot current password?</button>
                </div>
                <PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" value={currentPassword} onChange={setCurrentPassword} />
                <FieldError name="currentPassword" className={FIELD_ERROR} />
                {askForgot && (
                  <div id="cp-forgot" role="group" aria-label="Reset your password by email" className="mt-1 flex flex-col gap-2.5 rounded-xl border border-hmm-line bg-hmm-surface p-3 text-[13px] text-hmm-ink">
                    {forgotResult?.sent ? (
                      <p role="status" className="m-0">We’ve sent a reset link to your email. You’re still signed in.</p>
                    ) : (
                      <>
                        <p className="m-0">We’ll email a reset link to your sign-in address. You’ll stay signed in.</p>
                        {forgotResult?.error && <p role="alert" className="m-0 text-hmm-err">{forgotResult.error}</p>}
                        <div className="flex flex-wrap justify-end gap-2 max-sm:[&>button]:flex-1">
                          <button type="button" onClick={() => setAskForgot(false)} disabled={sending} className={`${SECONDARY} h-9`}>Cancel</button>
                          <button type="button" onClick={sendResetLink} disabled={sending} className={`${PRIMARY} h-9`}>{sending ? 'Sending…' : 'Send reset link'}</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="newPassword" className={FIELD_LABEL}>New Password <span className="text-hmm-err">*</span></label>
                <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" value={newPassword} onChange={setNewPassword} />
                <FieldError name="newPassword" className={`${FIELD_ERROR} whitespace-pre-line`} />
                {newPassword.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-0.5">
                    <div aria-hidden="true" className="grid grid-cols-4 gap-1.5">
                      {[0, 1, 2, 3].map(i => (
                        <i key={i} className={`h-[5px] rounded ${i < tier.segments ? SEGMENT[tier.segments - 1] : 'bg-hmm-line'}`} />
                      ))}
                    </div>
                    <small className="text-[12px] font-semibold text-hmm-ink-2">Password Strength: <span className="text-hmm-ink">{tier.label}</span></small>
                  </div>
                )}
              </div>

              <div className="rounded-[14px] border border-hmm-glass-line bg-hmm-surface px-4 py-3.5">
                <h3 className="m-0 mb-2 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted">Password Requirements</h3>
                <PasswordRulesLive password={newPassword} rules={RULES.map(r => ({ label: r.label, ok: rules[r.key] }))} />
                <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0">
                  {RULES.map(r => {
                    const ok = rules[r.key]
                    return (
                      <li key={r.key} className={`flex items-center gap-2.5 text-[13px] ${ok ? 'text-hmm-ink' : 'text-hmm-ink-2'}`}>
                        <span aria-hidden="true" className={`grid h-[18px] w-[18px] flex-none place-items-center rounded-full ${ok ? 'bg-hmm-teal text-white' : 'bg-hmm-subtle text-transparent'}`}>
                          <Icon className="h-[11px] w-[11px]">{HI.check}</Icon>
                        </span>
                        {r.label}<span className="sr-only">{ok ? ' (done)' : ' (not yet)'}</span>
                      </li>
                    )
                  })}
                  <li className="flex items-center gap-2.5 text-[13px] text-hmm-ink-2">
                    <span aria-hidden="true" className="h-[18px] w-[18px] flex-none rounded-full border-[1.5px] border-dashed border-hmm-line-strong" />
                    Cannot match last 5 previous passwords
                  </li>
                </ul>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirm" className={FIELD_LABEL}>Confirm New Password <span className="text-hmm-err">*</span></label>
                <PasswordInput id="confirm" name="confirm" autoComplete="new-password" value={confirmPassword} onChange={setConfirmPassword} matched={passwordsMatch} />
                <FieldError name="confirm" className={FIELD_ERROR} />
                {passwordsMatch && (
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-hmm-ink">
                    <Icon className="h-3.5 w-3.5 text-hmm-teal">{HI.check}</Icon>Passwords match successfully
                  </span>
                )}
              </div>
            </div>

            <p className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-line bg-hmm-navy-soft px-3.5 py-3 text-[13px] leading-[1.5] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-navy">{SHIELD}</Icon>
              <span>
                <b className="font-semibold">Session Revocation Guarantee:</b> Updating your password will keep your current session active, but will automatically sign out all other active sessions and devices for safety.
              </span>
            </p>
          </SheetBody>
          <SheetFooter hint="* Required">
            <button type="button" onClick={close} className={SECONDARY}>Cancel</button>
            <button type="submit" disabled={isPending || !!state?.success} className={PRIMARY}>
              <Icon>{LOCK}</Icon>{isPending ? 'Saving…' : 'Update Password'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>
    </SideSheet>
  )
}
