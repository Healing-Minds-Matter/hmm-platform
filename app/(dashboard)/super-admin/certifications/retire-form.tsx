'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { retireTypeAction } from '@/actions/certification-types'
import { formatCertDate, type CertificationTypeRow, type RetirementOption } from '@/lib/certification-types'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { BTN, BTN_SECONDARY, CONTROL, Icon, LABEL, Required, SI, Sheet, SheetFooter, SheetHeader, SheetSection } from '../clubs/club-sheet'

// Retire a type, or change a retirement (Story 10.2 Sc01, Sc02, Sc05; portal
// redesign, Dec 2026): a side sheet, or the same panel on its own page when
// opened directly. Same fields, rules and wording as before.

const ARCHIVE = <><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" /></>
// Dark text on the light dark-mode red, the same as the other danger buttons.
const BTN_DANGER = `${BTN} bg-hmm-err text-white hover:opacity-90 [.hmm-dark_&]:text-[#0A1322]`

export function RetireForm({ type, impact, today, inModal = false }: {
  type: CertificationTypeRow
  impact: { holders: number; validNow: number }
  today: string
  inModal?: boolean
}) {
  const router = useRouter()
  const close = inModal ? () => router.back() : (() => router.push(`/super-admin/certifications/${type.id}`))
  const [state, formAction, isPending] = useActionState(retireTypeAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  // Submitted without React's automatic reset, so a refused save keeps every choice (radios included).
  const onSubmit = useSubmitWithoutReset(formAction)
  const inEffect = type.status === 'retired'
  const existing = !!type.open_retirement_id
  const [option, setOption] = useState<RetirementOption>((state?.values?.option as RetirementOption | undefined) ?? type.retirement_option ?? 'keep')
  const [on, setOn] = useState(state?.values?.retire_on ?? type.retire_on ?? today)
  const lifetime = type.validity_value == null

  useEffect(() => {
    if (state?.success) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const future = on > today
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
  const stopping = option === 'stop'

  const choice = (value: RetirementOption, label: string, sub: string) => {
    const checked = option === value
    return (
      <label className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-[border-color,box-shadow] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-hmm-focus ${
        checked ? 'border-hmm-amber bg-hmm-surface shadow-[0_0_0_3px_var(--hmm-amber-tint)]' : 'border-hmm-line-strong bg-hmm-surface hover:border-hmm-ink-2'
      }`}>
        <input type="radio" name="option" value={value} checked={checked} onChange={() => setOption(value)} className="mt-0.5 h-4 w-4 flex-none accent-[var(--hmm-amber)]" />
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
        badge={<Icon className="h-[22px] w-[22px]">{ARCHIVE}</Icon>}
        badgeMuted
        title={existing ? `Change retirement · ${type.name}` : `Retire ${type.name}`}
        sub={<code className="font-mono">{type.code}</code>}
        onClose={close}
      />
      <form ref={bindForm} noValidate onSubmit={checkThen(onSubmit)} className="flex flex-1 flex-col overflow-hidden">
        <FormErrorsProvider value={fe}>
          <input type="hidden" name="type_id" value={type.id} />
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
            <p className="m-0 text-[13px] text-hmm-ink-2">
              {inEffect
                ? `Retired on ${formatCertDate(type.retire_on)}. You can still change what happens to holders; the change is recorded in the audit history.`
                : 'No one can receive this type after the retirement date, and you choose what happens to existing certificates. Nothing is deleted. This is separate from the programme’s Offered until date, which only stops new certificates.'}
            </p>
            {formLevelError(state) && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
                <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
                <span>{formLevelError(state)}</span>
              </div>
            )}

            <SheetSection id="retire-details" title="Retirement">
              {inEffect ? (
                <input type="hidden" name="retire_on" value={type.retire_on ?? ''} />
              ) : (
                <div className="flex max-w-[260px] flex-col gap-1.5">
                  <label htmlFor="retire_on" className={LABEL}>Retirement date<Required /></label>
                  <input id="retire_on" name="retire_on" type="date" min={today} required value={on} onChange={e => setOn(e.target.value)} className={`${CONTROL} h-[42px] w-full min-w-0 px-3`} autoFocus />
                  <FieldError name="retire_on" className="mt-0! text-hmm-err!" />
                </div>
              )}
              <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
                <legend className={`${LABEL} mb-2.5`}>
                  What happens to the {impact.holders} {plural(impact.holders, 'person', 'people')} who hold it?<Required />
                </legend>
                {choice('keep', 'Keep existing certificates valid', lifetime ? 'They stay valid for life.' : 'Each stays valid until its own expiry date.')}
                {choice('stop', 'Stop existing certificates', 'All certificates of this type stop being valid from the retirement date.')}
                <FieldError name="option" className="mt-0! text-hmm-err!" />
              </fieldset>
              <div role="status" className={`flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px] ${stopping && impact.validNow ? 'bg-hmm-warn-soft' : 'bg-hmm-navy-soft'}`}>
                <Icon className={`mt-px h-4 w-4 flex-none ${stopping && impact.validNow ? 'text-hmm-warn' : 'text-hmm-navy'}`}>{stopping ? SI.warn : SI.info}</Icon>
                <span className="text-hmm-ink">
                  {stopping
                    ? <><b className="font-semibold">{impact.validNow} {plural(impact.validNow, 'certificate that is', 'certificates that are')} valid now will stop being valid {future ? `on ${formatCertDate(on)}` : 'straight away'}.</b><span className="block text-hmm-ink-2">They’ll show as “Stopped (programme retired)”.</span></>
                    : <b className="font-semibold">{impact.validNow} valid {plural(impact.validNow, 'certificate stays', 'certificates stay')} valid until {plural(impact.validNow, 'it expires', 'they expire')}.</b>}
                </span>
              </div>
              {!inEffect && future && <small className="text-[12px] text-hmm-muted">Before the date, the type shows as “Active · retires {formatCertDate(on)}”.</small>}
            </SheetSection>
          </div>

          <SheetFooter hint="* Required">
            <button type="button" onClick={close} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={isPending} className={BTN_DANGER}>
              {isPending ? 'Saving…' : existing ? 'Save' : 'Retire type'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>
    </Sheet>
  )
}
