'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { reactivateTypeAction } from '@/actions/certification-types'
import { formatCertDate, programmeEnded, programmePeriodLabel, type CertificationTypeRow } from '@/lib/certification-types'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { BTN_PRIMARY, BTN_SECONDARY, CONTROL, Icon, LABEL, Required, SI } from '../clubs/club-sheet'

// Reactivate a retired type (Story 10.2 Sc06, Sc07; portal redesign, Dec
// 2026): a centred confirm box, or the same box on its own page when opened
// directly. Same field, rules and wording as before.

const REACTIVATE = <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>

export function ReactivateForm({ type, stopped, today, inModal = false }: {
  type: CertificationTypeRow
  stopped: number
  today: string
  inModal?: boolean
}) {
  const router = useRouter()
  const close = inModal ? () => router.back() : (() => router.push(`/super-admin/certifications/${type.id}`))
  const [state, formAction, isPending] = useActionState(reactivateTypeAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  // Submitted without React's automatic reset, so a refused save keeps every choice (radios included).
  const onSubmit = useSubmitWithoutReset(formAction)
  const v = state?.values
  const [from, setFrom] = useState(v?.from ?? today)
  // Reactivating on (or before) the retirement date cancels the retirement, so
  // nothing stays stopped; a later date keeps stopped certificates stopped.
  const cancels = !!type.retire_on && !!from && from <= type.retire_on
  const certs = `${stopped} ${stopped === 1 ? 'certificate' : 'certificates'}`

  useEffect(() => {
    if (state?.success) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <form ref={bindForm} noValidate onSubmit={checkThen(onSubmit)} className="hmm-chrome hmm-pop flex flex-col gap-4 rounded-[20px] border border-hmm-line bg-hmm-surface p-6 text-hmm-ink shadow-hmm-lg font-[family-name:var(--font-inter)] max-sm:p-5">
      <FormErrorsProvider value={fe}>
        <input type="hidden" name="type_id" value={type.id} />
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-hmm-amber-tint text-hmm-amber-ink"><Icon className="h-5 w-5">{REACTIVATE}</Icon></span>
          <div className="min-w-0 flex-1">
            <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[17px] font-bold! tracking-[-0.01em]!">Reactivate {type.name}?</h2>
            <p className="mt-0.5 text-[12.5px] text-hmm-muted">
              <code className="font-mono">{type.code}</code> · retired on {formatCertDate(type.retire_on)}
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="grid h-9 w-9 flex-none place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
            <Icon className="h-[18px] w-[18px]">{SI.x}</Icon>
          </button>
        </div>

        {formLevelError(state) && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
            <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
            <span>{formLevelError(state)}</span>
          </div>
        )}

        <p className="m-0 text-[13.5px] text-hmm-ink-2">Reactivating lets it be awarded again and its certificate design be edited.</p>

        <div className="flex max-w-[260px] flex-col gap-1.5">
          <label htmlFor="from" className={LABEL}>Offered again from<Required /></label>
          <input id="from" name="from" type="date" min={today} required value={from} onChange={e => setFrom(e.target.value)} className={`${CONTROL} h-[42px] w-full min-w-0 px-3`} autoFocus />
          <FieldError name="from" className="mt-0! text-hmm-err!" />
          <small className="text-[12px] text-hmm-muted">The programme period ({programmePeriodLabel(type)}) doesn’t change. Use Edit to change it.</small>
        </div>

        {programmeEnded(type, from || today) && (
          <div role="note" className="flex items-start gap-2.5 rounded-xl bg-hmm-warn-soft px-3.5 py-3 text-[13px] text-hmm-ink">
            <Icon className="mt-px h-4 w-4 flex-none text-hmm-warn">{SI.warn}</Icon>
            <span>The programme period ended on {formatCertDate(type.offered_until)}, so no new certificates can be added even after reactivating. To award it again, change Offered until with Edit.</span>
          </div>
        )}

        <div className="flex items-start gap-2.5 rounded-xl bg-hmm-navy-soft px-3.5 py-3 text-[13px]">
          <Icon className="mt-px h-4 w-4 flex-none text-hmm-navy">{SI.info}</Icon>
          <span>
            <b className="block font-semibold text-hmm-ink">Existing certificates</b>
            <span className="text-hmm-ink-2">
              {type.retirement_option !== 'stop'
                ? 'Certificates were kept valid at retirement, so nothing changes for them.'
                : cancels
                ? `Reactivating from the retirement date (${formatCertDate(type.retire_on)}) cancels the retirement, so the ${certs} that stopped ${stopped === 1 ? 'becomes' : 'become'} valid again.`
                : `${certs} stopped when the type retired. They stay stopped; holders can be renewed to become valid again.`}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap justify-end gap-2.5">
          <button type="button" onClick={close} className={BTN_SECONDARY}>Cancel</button>
          <button type="submit" disabled={isPending} className={BTN_PRIMARY}>
            {!isPending && <Icon className="h-4 w-4">{REACTIVATE}</Icon>}
            {isPending ? 'Saving…' : 'Reactivate type'}
          </button>
        </div>
      </FormErrorsProvider>
    </form>
  )
}
