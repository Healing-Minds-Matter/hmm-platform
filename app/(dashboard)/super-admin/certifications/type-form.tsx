'use client'

import { useActionState, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { createTypeAction, updateTypeAction } from '@/actions/certification-types'
import { TYPE_TEXT, formatCertDate, issuedBanner, type CertificationTypeRow, type IssuedFacts } from '@/lib/certification-types'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { BTN_PRIMARY, BTN_SECONDARY, CONTROL, Icon, LABEL, Required, SI, Sheet, SheetFooter, SheetHeader, SheetSection } from '../clubs/club-sheet'
import { CERT } from './cert-list-parts'

// New / Edit certification type (Story 10.1; portal redesign, Dec 2026): a
// side sheet over the page it was opened from, or the same panel on its own
// page when opened directly. Same fields, names and rules as before.
// Retiring isn't part of this form: it has its own Retire type action on the type's page.

const LOCK = <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>
const INPUT = `${CONTROL} h-[42px] px-3`
const LOCKED_INPUT = `${INPUT} cursor-not-allowed bg-hmm-subtle! pr-9 text-hmm-ink-2`
const HELP = 'text-[12px] text-hmm-muted'
const UNITS = [{ value: 'years', label: 'Years' }, { value: 'months', label: 'Months' }] as const

const Field = ({ children }: { children: ReactNode }) => <div className="flex min-w-0 flex-col gap-1.5">{children}</div>
const LockIcon = () => <Icon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-hmm-muted">{LOCK}</Icon>
const Optional = () => <span className="font-normal text-hmm-muted"> (optional)</span>

export function TypeForm({ type, issued, today, inModal = false }: {
  type?: CertificationTypeRow
  issued?: IssuedFacts
  today?: string               // default Offered from for a new type
  inModal?: boolean
}) {
  const router = useRouter()
  const editing = !!type
  const close = inModal ? () => router.back() : (() => router.push(editing ? `/super-admin/certifications/${type.id}` : '/super-admin/certifications'))
  const [state, formAction, isPending] = useActionState(editing ? updateTypeAction : createTypeAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  // Submitted without React's automatic reset, so a refused save keeps every choice (radios included).
  const onSubmit = useSubmitWithoutReset(formAction)
  const v = state?.values
  // Once any certificate of the type exists, its code and Offered from are fixed.
  const locked = editing && (issued?.certificates ?? 0) > 0
  const latest = locked ? issued?.latestAchievedOn ?? null : null

  const [kind, setKind] = useState<'lifetime' | 'fixed'>(
    (v?.validity_kind as 'lifetime' | 'fixed' | undefined) ?? (type ? (type.validity_value == null ? 'lifetime' : 'fixed') : 'fixed')
  )
  const [unit, setUnit] = useState<string>(v?.validity_unit ?? type?.validity_unit ?? 'years')
  const [from, setFrom] = useState(v?.offered_from ?? type?.offered_from ?? today ?? '')

  useEffect(() => {
    if (!state?.success) return
    if (editing) close()
    else router.push(`/super-admin/certifications/${state.id}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  // Offered until can't be before Offered from, or (once issued) before the latest date achieved.
  const untilMin = latest && latest > from ? latest : from

  const option = (value: 'lifetime' | 'fixed', label: string, sub: string) => {
    const on = kind === value
    return (
      <label className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-[border-color,box-shadow] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-hmm-focus ${
        on ? 'border-hmm-amber bg-hmm-surface shadow-[0_0_0_3px_var(--hmm-amber-tint)]' : 'border-hmm-line-strong bg-hmm-surface hover:border-hmm-ink-2'
      }`}>
        <input type="radio" name="validity_kind" value={value} checked={on} onChange={() => setKind(value)} className="mt-0.5 h-4 w-4 flex-none accent-[var(--hmm-amber)]" />
        <span className="flex min-w-0 flex-col">
          <b className="text-[13.5px] font-semibold text-hmm-ink">{label}</b>
          <small className="text-[12px] text-hmm-muted">{sub}</small>
        </span>
      </label>
    )
  }

  return (
    <Sheet>
      <SheetHeader
        badge={<Icon className="h-[22px] w-[22px]">{CERT}</Icon>}
        title={editing ? `Edit ${type.name}` : 'New certification type'}
        sub={editing ? 'Changes apply to certificates issued from now on.' : 'Define a certification HMM recognises. Its digital certificate design can be added afterwards.'}
        onClose={close}
      />
      <form ref={bindForm} noValidate onSubmit={checkThen(onSubmit)} className="flex flex-1 flex-col overflow-hidden">
        <FormErrorsProvider value={fe}>
          {editing && <input type="hidden" name="id" value={type.id} />}
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
            {locked && (
              <div role="note" className="flex items-start gap-2.5 rounded-xl border border-hmm-glass-line bg-hmm-navy-soft px-3.5 py-3 text-[13px] text-hmm-ink">
                <Icon className="mt-px h-4 w-4 flex-none text-hmm-navy">{SI.info}</Icon>
                <span>{issuedBanner(issued?.people ?? 0)}</span>
              </div>
            )}
            {formLevelError(state) && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
                <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
                <span>{formLevelError(state)}</span>
              </div>
            )}

            <SheetSection id="type-certification" title="Certification">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field>
                  <label htmlFor="name" className={LABEL}>Name<Required /></label>
                  <input id="name" name="name" required maxLength={120} defaultValue={v?.name ?? type?.name} placeholder="e.g. Psychological First Aid" className={INPUT} autoFocus />
                  <FieldError name="name" className="mt-0! text-hmm-err!" />
                </Field>
                <Field>
                  <label htmlFor="code" className={LABEL}>Code<Required /></label>
                  <div className="relative">
                    <input id="code" name="code" required maxLength={12} defaultValue={locked ? type?.code : v?.code ?? type?.code} readOnly={locked} aria-readonly={locked || undefined}
                      placeholder="e.g. PFA" aria-describedby="code-hint" className={`${locked ? LOCKED_INPUT : INPUT} w-full font-mono uppercase placeholder:normal-case`} />
                    {locked && <LockIcon />}
                  </div>
                  <FieldError name="code" className="mt-0! text-hmm-err!" />
                </Field>
              </div>
              <small id="code-hint" className={`${HELP} -mt-2`}>
                {locked ? `${TYPE_TEXT.lockedHint} The code is part of every certificate number.` : 'Letters, numbers and hyphens. Used in certificate numbers (HMM-CODE-YEAR-number). Fixed once certificates are issued.'}
              </small>
              <Field>
                <label htmlFor="issuing_body" className={LABEL}>Issuing body<Optional /></label>
                <input id="issuing_body" name="issuing_body" defaultValue={v?.issuing_body ?? type?.issuing_body ?? ''} placeholder="e.g. the training institute's name" className={INPUT} />
              </Field>
              <Field>
                <label htmlFor="description" className={LABEL}>Description<Optional /></label>
                <textarea id="description" name="description" rows={3} defaultValue={v?.description ?? type?.description ?? ''} className={`${CONTROL} min-h-10 resize-y px-3 py-[9px]`} />
              </Field>
            </SheetSection>

            <fieldset className="m-0 min-w-0 border-0 p-0" aria-describedby="validity-hint">
              <legend className="sr-only">{TYPE_TEXT.validityLabel}</legend>
              <SheetSection id="type-validity" title={`${TYPE_TEXT.validityLabel} *`}>
                <small id="validity-hint" className={HELP}>{TYPE_TEXT.validityHint}</small>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {option('lifetime', 'Lifetime', 'Certificates never expire.')}
                  {option('fixed', 'Fixed length', 'Expiry is counted from the date achieved.')}
                </div>
                <FieldError name="validity_kind" className="mt-0! text-hmm-err!" />
                {kind === 'fixed' && (
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <Field>
                      <label htmlFor="validity_value" className={LABEL}>Length</label>
                      <input id="validity_value" name="validity_value" type="number" min={1} max={120} required defaultValue={v?.validity_value ?? type?.validity_value ?? 2} className={INPUT} />
                      <FieldError name="validity_value" className="mt-0! text-hmm-err!" />
                    </Field>
                    <Field>
                      <span id="unit-label" className={LABEL}>Unit</span>
                      <input type="hidden" name="validity_unit" value={unit} />
                      <div role="group" aria-labelledby="unit-label" className="inline-flex h-[42px] gap-0.5 rounded-xl bg-hmm-surface p-1 ring-1 ring-hmm-line-strong">
                        {UNITS.map(u => (
                          <button
                            key={u.value}
                            type="button"
                            aria-pressed={unit === u.value}
                            onClick={() => setUnit(u.value)}
                            className={`flex-1 rounded-lg px-3 text-[13px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${
                              unit === u.value ? 'bg-hmm-amber-tint font-semibold text-hmm-amber-ink' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
                            }`}
                          >
                            {u.label}
                          </button>
                        ))}
                      </div>
                      <FieldError name="validity_unit" className="mt-0! text-hmm-err!" />
                    </Field>
                  </div>
                )}
              </SheetSection>
            </fieldset>

            <fieldset className="m-0 min-w-0 border-0 p-0" aria-describedby="period-hint">
              <legend className="sr-only">{TYPE_TEXT.periodLabel}</legend>
              <SheetSection id="type-period" title={TYPE_TEXT.periodLabel}>
                <small id="period-hint" className={HELP}>{TYPE_TEXT.periodHint}</small>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <Field>
                    <label htmlFor="offered_from" className={LABEL}>{TYPE_TEXT.offeredFromLabel}<Required /></label>
                    <div className="relative">
                      {locked ? (
                        <input id="offered_from" name="offered_from" type="date" readOnly aria-readonly="true" value={type?.offered_from ?? ''} aria-describedby="from-hint" className={`${LOCKED_INPUT} w-full min-w-0`} />
                      ) : (
                        <input id="offered_from" name="offered_from" type="date" required value={from} onChange={e => setFrom(e.target.value)} aria-describedby="from-hint" className={`${INPUT} w-full min-w-0`} />
                      )}
                      {locked && <LockIcon />}
                    </div>
                    <FieldError name="offered_from" className="mt-0! text-hmm-err!" />
                    <small id="from-hint" className={HELP}>{locked ? TYPE_TEXT.lockedHint : TYPE_TEXT.offeredFromHint}</small>
                  </Field>
                  <Field>
                    <label htmlFor="offered_until" className={LABEL}>{TYPE_TEXT.offeredUntilLabel}<Optional /></label>
                    <input id="offered_until" name="offered_until" type="date" min={untilMin || undefined} defaultValue={v?.offered_until ?? type?.offered_until ?? ''} aria-describedby="until-hint" className={`${INPUT} w-full min-w-0`} />
                    <FieldError name="offered_until" className="mt-0! text-hmm-err!" />
                  </Field>
                </div>
                <small id="until-hint" className={HELP}>
                  {TYPE_TEXT.offeredUntilHint}{latest ? ` It can’t be earlier than ${formatCertDate(latest)}, the latest date achieved on an issued certificate.` : ''} It stops new certificates only; existing ones stay as they are. To stop existing certificates, retire the type instead.
                </small>
              </SheetSection>
            </fieldset>
          </div>

          <SheetFooter hint="* Required">
            <button type="button" onClick={close} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={isPending} className={BTN_PRIMARY}>
              {!isPending && <Icon className="h-4 w-4">{SI.check}</Icon>}
              {isPending ? 'Saving…' : editing ? 'Save changes' : 'Create type'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>
    </Sheet>
  )
}
