'use client'

// Change sign-in email as a side sheet (HMM-349). Same action, rules and
// messages as before (requestEmailChangeAction): new email + current
// password, both addresses get a confirmation link, nothing changes until
// both are clicked. Only the layout is new: a sheet with three steps.

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { requestEmailChangeAction } from '@/actions/auth'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { SHEET_FORM, SheetBody, SheetFooter, SideSheet } from '@/components/hmm/side-sheet'
import { HI, Icon } from '@/components/hmm/ui'
import { PasswordBox } from './password-box'
import { BOX, FIELD_ERROR, FIELD_LABEL, HINT, PRIMARY, SECONDARY } from './profile-ui'
import { useCloseSheet } from './use-close-sheet'

const MAIL = <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>

const STEPS = [
  ['We email a link to both addresses', 'Your current and your new email.'],
  ['You click the link in each email', 'Links expire after a while; you can request new ones.'],
  ['Your sign-in email changes', 'Use the new email from then on.'],
] as const

export function ChangeEmailSheet({ currentEmail, pendingEmail = null, standalone = false }: {
  currentEmail: string
  /** A change already awaiting confirmation; a new request replaces it. */
  pendingEmail?: string | null
  /** Opened straight from its URL rather than from the Profile page. */
  standalone?: boolean
}) {
  const router = useRouter()
  const close = useCloseSheet(standalone)
  const [state, formAction, isPending] = useActionState(requestEmailChangeAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen, clear } = fe
  // Submitted without React's automatic reset, so a refused request keeps what was typed.
  const submit = useSubmitWithoutReset(formAction)
  const [showPassword, setShowPassword] = useState(false)

  // Refresh the profile underneath so its Sign-in email section shows "pending".
  useEffect(() => {
    if (state?.success) router.refresh()
  }, [state, router])

  const done = !!state?.success
  const formError = formLevelError(state)

  return (
    <SideSheet
      title={done ? 'Check both inboxes' : 'Change sign-in email'}
      sub={done ? 'Your sign-in email has not changed yet.' : 'You’ll confirm from both inboxes.'}
      badge={MAIL}
      onClose={close}
    >
      {done ? (
        <>
          <SheetBody>
            <div role="status" className="flex flex-col gap-3 text-[13.5px] leading-[1.6] text-hmm-ink-2">
              <p className="m-0">We’ve sent a confirmation link to <b className="font-semibold text-hmm-ink">both</b> addresses:</p>
              <ul className="m-0 flex list-none flex-col gap-1 rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-4">
                <li>Current: <b className="break-all font-semibold text-hmm-ink">{currentEmail}</b></li>
                <li>New: <b className="break-all font-semibold text-hmm-ink">{state.newEmail}</b></li>
              </ul>
              <p className="m-0">
                Click the link in <b className="font-semibold text-hmm-ink">each</b> email. Your sign-in email changes only
                after both are confirmed. Until then, keep signing in with your current email.
              </p>
              <p className={`m-0 ${HINT}`}>Didn’t ask for this? Don’t click either link; your email will stay the same.</p>
            </div>
          </SheetBody>
          <SheetFooter>
            <button type="button" onClick={close} className={PRIMARY}>Done</button>
          </SheetFooter>
        </>
      ) : (
        <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className={SHEET_FORM} aria-busy={isPending}>
          <FormErrorsProvider value={fe}>
            <SheetBody>
              {formError && (
                <p role="alert" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
                  <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{formError}</span>
                </p>
              )}

              {pendingEmail && (
                <p role="note" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-warn/40 bg-hmm-warn-soft px-3.5 py-3 text-[13px] text-hmm-ink">
                  <Icon className="mt-px h-4 w-4 flex-none text-hmm-amber-ink">{HI.info}</Icon>
                  <span>You have a pending change to <b className="break-all font-semibold">{pendingEmail}</b>. Sending new links will cancel it, and the links already sent will stop working.</span>
                </p>
              )}

              <div className="grid gap-3.5 rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-4">
                <div className="flex flex-col gap-1.5">
                  <span className={FIELD_LABEL} id="ce-current-label">Current email</span>
                  <p aria-labelledby="ce-current-label" className="m-0 flex min-h-[42px] items-center gap-2 break-all rounded-xl border border-hmm-line bg-hmm-surface/60 px-3 py-2 text-[13.5px] text-hmm-ink-2">
                    <Icon className="h-4 w-4 flex-none text-hmm-muted">{MAIL}</Icon>{currentEmail}
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="newEmail" className={FIELD_LABEL}>New email<span className="text-hmm-err" aria-hidden="true"> *</span></label>
                  <input
                    id="newEmail"
                    name="newEmail"
                    type="email"
                    required
                    // Not "email": Chrome filled in the current address, which is never a valid new one (QA 8 Dec).
                    autoComplete="off"
                    placeholder="e.g. you@healingmindsmatter.org"
                    onChange={() => clear('newEmail')}
                    className={`${BOX} text-[16px]`}
                  />
                  <FieldError name="newEmail" className={FIELD_ERROR} />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="currentPassword" className={FIELD_LABEL}>Your password<span className="text-hmm-err" aria-hidden="true"> *</span></label>
                  <PasswordBox
                    id="currentPassword"
                    name="currentPassword"
                    autoComplete="current-password"
                    visible={showPassword}
                    onToggle={() => setShowPassword(v => !v)}
                    onChange={() => clear('currentPassword')}
                    describedBy="ce-pw-hint"
                  />
                  <FieldError name="currentPassword" className={FIELD_ERROR} />
                  <p id="ce-pw-hint" className={`m-0 ${HINT}`}>So we know it’s really you.</p>
                </div>
              </div>

              <section aria-labelledby="ce-steps">
                <h3 id="ce-steps" className="m-0 mb-2 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted">How this works</h3>
                <ol className="m-0 flex list-none flex-col gap-3 p-0">
                  {STEPS.map(([title, text], i) => (
                    <li key={title} className="flex items-start gap-3">
                      <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-full bg-hmm-subtle text-[12.5px] font-bold text-hmm-ink-2">{i + 1}</span>
                      <span className="flex flex-col gap-0.5">
                        <b className="text-[13.5px] font-semibold text-hmm-ink">{title}</b>
                        <small className="text-[12.5px] text-hmm-muted">{text}</small>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            </SheetBody>
            <SheetFooter>
              <button type="button" onClick={close} className={SECONDARY}>Cancel</button>
              <button type="submit" disabled={isPending} className={PRIMARY}>
                <Icon>{MAIL}</Icon>{isPending ? 'Sending…' : 'Send confirmation links'}
              </button>
            </SheetFooter>
          </FormErrorsProvider>
        </form>
      )}
    </SideSheet>
  )
}
