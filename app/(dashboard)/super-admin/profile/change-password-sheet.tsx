'use client'

// Change password as a side sheet (HMM-349). Same action and rules as before
// (changePasswordAction, Story 1.3): current password checked without saying
// which part failed, at least 12 characters with A–Z, a–z, 0–9 and a symbol,
// not your name, email or a common password, not one of your last 5, other
// devices signed out. "Forgot it?" emails a reset link to your own sign-in
// address after an in-sheet confirm, and you stay signed in (HMM-359).

import { startTransition, useActionState, useEffect, useState } from 'react'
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
import { PasswordBox } from './password-box'
import { passwordStrength } from './profile-model'
import { FIELD_ERROR, FIELD_LABEL, PRIMARY, SECONDARY, TEXT_LINK } from './profile-ui'
import { useCloseSheet } from './use-close-sheet'

const LOCK = <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>

export const PASSWORD_RULES = [
  { key: 'minLength', label: `At least ${PASSWORD_MIN_LENGTH} characters` },
  { key: 'hasUppercase', label: 'An uppercase letter (A–Z)' },
  { key: 'hasLowercase', label: 'A lowercase letter (a–z)' },
  { key: 'hasNumber', label: 'A number (0–9)' },
  { key: 'hasSpecial', label: 'A symbol (!@#$%^&*)' },
] as const

// Checked by the server when you save, so shown without a tick.
export const SERVER_RULES = [
  'Not your name, your email or a common password (checked when you save)',
  'Different from your last 5 passwords (checked when you save)',
]

const SEGMENT = ['bg-hmm-err', 'bg-hmm-warn', 'bg-hmm-amber', 'bg-hmm-teal']

export function ChangePasswordSheet({ ageText, standalone = false, needsFreshSignIn = false }: {
  /** e.g. "Last changed 46 days ago". */
  ageText: string
  /** Opened straight from its URL rather than from the Profile page. */
  standalone?: boolean
  /** HMM-638: this sign-in is too old to change the password (known before submit). */
  needsFreshSignIn?: boolean
}) {
  const router = useRouter()
  const close = useCloseSheet(standalone)
  const [state, formAction, isPending] = useActionState(changePasswordAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen, clear } = fe
  // Submitted without React's automatic reset, so a refused save keeps what was typed.
  const submit = useSubmitWithoutReset(formAction)

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState({ current: false, next: false, confirm: false })
  const [askForgot, setAskForgot] = useState(false)
  const [sending, setSending] = useState(false)
  const [forgotResult, setForgotResult] = useState<{ sent?: true; error?: string } | null>(null)

  const rules = checkPasswordRules(next)
  const passed = Object.values(rules).filter(Boolean).length
  const strength = passwordStrength(passed)
  const allRules = passed === PASSWORD_RULES.length
  const matches = confirm.length > 0 && next === confirm
  const ready = current.length > 0 && allRules && confirm.length > 0

  // "Last changed" on the page underneath becomes "Changed today".
  useEffect(() => {
    if (state?.success) router.refresh()
  }, [state, router])

  function forgot() {
    setSending(true)
    startTransition(async () => {
      setForgotResult(await sendOwnPasswordResetAction())
      setSending(false)
    })
  }

  const formError = formLevelError(state)

  if (state?.success) {
    return (
      <SideSheet title="Password updated" sub="Changed today" badge={LOCK} onClose={close}>
        <SheetBody>
          <div role="status" className="flex flex-col gap-3 text-[13.5px] leading-[1.6] text-hmm-ink-2">
            <p className="m-0">Your password has been updated. You’re still signed in here; your other devices and browsers have been signed out.</p>
            <p className="m-0">If you did not make this change, please contact support immediately.</p>
          </div>
        </SheetBody>
        <SheetFooter>
          <button type="button" onClick={close} className={PRIMARY}>Done</button>
        </SheetFooter>
      </SideSheet>
    )
  }

  // HMM-638: a fresh sign-in is needed first, known up front or from the save.
  if (needsFreshSignIn || state?.reauthRequired) {
    return (
      <SideSheet title="Change password" sub={ageText} badge={LOCK} onClose={close}>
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
    <SideSheet title="Change password" sub={ageText} badge={LOCK} onClose={close}>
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
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="currentPassword" className={FIELD_LABEL}>Current password<span className="text-hmm-err" aria-hidden="true"> *</span></label>
                  <button type="button" onClick={() => setAskForgot(true)} aria-expanded={askForgot} aria-controls="cp-forgot" className={TEXT_LINK}>Forgot it?</button>
                </div>
                <PasswordBox
                  id="currentPassword" name="currentPassword" autoComplete="current-password"
                  visible={show.current} onToggle={() => setShow(s => ({ ...s, current: !s.current }))}
                  value={current} onChange={v => { setCurrent(v); clear('currentPassword') }}
                />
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
                          <button type="button" onClick={forgot} disabled={sending} className={`${PRIMARY} h-9`}>{sending ? 'Sending…' : 'Send reset link'}</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="newPassword" className={FIELD_LABEL}>New password<span className="text-hmm-err" aria-hidden="true"> *</span></label>
                <PasswordBox
                  id="newPassword" name="newPassword" autoComplete="new-password"
                  visible={show.next} onToggle={() => setShow(s => ({ ...s, next: !s.next }))}
                  value={next} onChange={v => { setNext(v); clear('newPassword') }}
                  describedBy="cp-rules"
                />
                <FieldError name="newPassword" className={`${FIELD_ERROR} whitespace-pre-line`} />
                {next.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-0.5">
                    <div aria-hidden="true" className="grid grid-cols-4 gap-1.5">
                      {[0, 1, 2, 3].map(i => (
                        <i key={i} className={`h-[5px] rounded ${i < strength.segments ? SEGMENT[strength.segments - 1] : 'bg-hmm-line'}`} />
                      ))}
                    </div>
                    <small className="text-[12px] font-semibold text-hmm-ink-2">Strength: {strength.label}</small>
                  </div>
                )}
              </div>

              <div id="cp-rules" className="rounded-[14px] border border-hmm-glass-line bg-hmm-surface px-4 py-3.5">
                <p className="m-0 mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">Your new password needs</p>
                <PasswordRulesLive password={next} rules={PASSWORD_RULES.map(r => ({ label: r.label, ok: rules[r.key] }))} />
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {PASSWORD_RULES.map(r => {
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
                  {SERVER_RULES.map(text => (
                    <li key={text} className="flex items-center gap-2.5 text-[13px] text-hmm-ink-2">
                      <span aria-hidden="true" className="h-[18px] w-[18px] flex-none rounded-full border-[1.5px] border-dashed border-hmm-line-strong" />
                      {text}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirm" className={FIELD_LABEL}>Confirm new password<span className="text-hmm-err" aria-hidden="true"> *</span></label>
                <PasswordBox
                  id="confirm" name="confirm" autoComplete="new-password"
                  visible={show.confirm} onToggle={() => setShow(s => ({ ...s, confirm: !s.confirm }))}
                  value={confirm} onChange={v => { setConfirm(v); clear('confirm') }}
                  matched={matches}
                />
                <FieldError name="confirm" className={FIELD_ERROR} />
                {matches && (
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-hmm-ink">
                    <Icon className="h-3.5 w-3.5 text-hmm-teal">{HI.check}</Icon>Passwords match
                  </span>
                )}
              </div>
            </div>

            <p className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-line bg-hmm-navy-soft px-3.5 py-3 text-[13px] leading-[1.45] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-navy">{HI.info}</Icon>
              <span>You’ll stay signed in here. All your other devices and browsers will be signed out.</span>
            </p>
          </SheetBody>
          <SheetFooter>
            <button type="button" onClick={close} className={SECONDARY}>Cancel</button>
            <button type="submit" disabled={!ready || isPending} className={PRIMARY}>
              <Icon>{HI.check}</Icon>{isPending ? 'Saving…' : 'Update password'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>
    </SideSheet>
  )
}
