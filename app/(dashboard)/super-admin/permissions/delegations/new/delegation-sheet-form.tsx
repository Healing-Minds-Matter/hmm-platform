'use client'

import { useActionState, useEffect, useState } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { createDelegationAction, searchDelegatesAction, searchPermissionPeopleAction } from '@/actions/permissions'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { SHEET_FORM, SheetBody, SheetFooter, SheetSection } from '@/components/hmm/side-sheet'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { CONTROL, HI, Icon, LABEL } from '@/components/hmm/ui'
import { delegationSummary, type PickerPerson } from '@/lib/permission-form-view'
import { canCover, coverHelp } from '@/lib/delegation-rule'
import { Avatar, BTN_P, BTN_S, P } from '../../perm-ui'
import { SAVED } from '../../permissions-view'
import { PersonPicker } from '../../person-picker'

const ERR_FIELD = 'mt-0! text-hmm-err!'

// Create delegation (portal redesign, HMM-346), shown in a side sheet. The
// Profile page's pop-up still uses the classic NewDelegationForm.
export function DelegationSheetForm({ hasPeople, onClose }: {
  /** Whether any active Champion or Gatekeeper exists (HMM-632: people are searched as you type). */
  hasPeople: boolean
  onClose: () => void
}) {
  const [state, formAction, isPending] = useActionState(createDelegationAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const [delegator, setDelegator] = useState<PickerPerson | null>(null)
  const [delegate, setDelegate] = useState<PickerPerson | null>(null)
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const summary = delegationSummary(delegator, delegate, startsAt, endsAt)
  // HMM-624: only people who may cover the chosen delegator are offered (the
  // server applies the same rule to the search, HMM-632).
  const searchDelegates = (query: string) => searchDelegatesAction(delegator?.id ?? null, query)
  // Whether anyone at all may cover the chosen delegator, for the note below.
  const [noCoverFor, setNoCoverFor] = useState<string | null>(null)
  useEffect(() => {
    if (!delegator) return
    let live = true
    searchDelegatesAction(delegator.id, '').then(found => { if (live) setNoCoverFor(found.length ? null : delegator.id) }, () => {})
    return () => { live = false }
  }, [delegator])
  const noCover = !!delegator && noCoverFor === delegator.id

  // A covering person who doesn't qualify for the new delegator is cleared.
  function pickDelegator(next: PickerPerson) {
    setDelegator(next)
    if (delegate && !canCover(next, delegate)) setDelegate(null)
  }

  const showSaved = useSavedMessage()
  useEffect(() => {
    if (state?.success) {
      showSaved(SAVED.delegationCreated)
      onClose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className={SHEET_FORM}>
      <FormErrorsProvider value={fe}>
        <SheetBody>
          {formLevelError(state) && (
            <p role="alert" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{formLevelError(state)}</span>
            </p>
          )}
          <SheetSection title="Who">
            <div className="flex flex-col gap-1.5">
              <PersonPicker name="delegator_id" label="Delegator" placeholder="Whose access is being shared…" search={searchPermissionPeopleAction} value={delegator} onChange={pickDelegator} />
              <FieldError name="delegator_id" className={ERR_FIELD} />
              <p className="m-0 text-[12px] text-hmm-muted">Usually a Champion going on leave.</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <PersonPicker name="delegate_id" label="Delegate" placeholder="Who borrows it…" search={searchDelegates} value={delegate} onChange={setDelegate} />
              <FieldError name="delegate_id" className={ERR_FIELD} />
              <p className="m-0 text-[12px] text-hmm-muted">{coverHelp(delegator)}</p>
              {noCover && <p className="m-0 text-[12px] text-hmm-muted">Nobody else qualifies to cover this person right now.</p>}
              <p className="m-0 text-[12px] text-hmm-muted">The delegate keeps their own access and also gains the delegator’s full access for the dates below.</p>
            </div>
            {!hasPeople && <p className="m-0 text-[12px] text-hmm-muted">No active Champions or Gatekeepers exist yet.</p>}
          </SheetSection>
          <SheetSection title="When">
            <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="starts_at" className={LABEL}>Starts <span className="text-hmm-err">*</span></label>
                <input id="starts_at" name="starts_at" type="date" required value={startsAt} onChange={e => setStartsAt(e.target.value)} className={`${CONTROL} h-10 px-3`} />
                <FieldError name="starts_at" className={ERR_FIELD} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="ends_at" className={LABEL}>Ends <span className="text-hmm-err">*</span></label>
                <input id="ends_at" name="ends_at" type="date" required value={endsAt} onChange={e => setEndsAt(e.target.value)} className={`${CONTROL} h-10 px-3`} />
                <FieldError name="ends_at" className={ERR_FIELD} />
              </div>
            </div>
            <p className="m-0 text-[12px] text-hmm-muted">Sri Lanka days: from the start of the first day to the end of the last.</p>
          </SheetSection>
          {/* Always on the page, so screen readers announce the sentence when it appears. */}
          <div role="status" className={summary ? 'flex flex-wrap items-center gap-2 rounded-[14px] border border-hmm-amber/30 bg-hmm-amber-tint px-4 py-3.5' : 'sr-only'}>
            {summary && (
              <>
                <Avatar name={delegator?.full_name} small />
                <Icon className="h-4 w-4 flex-none text-hmm-amber-ink">{P.arrow}</Icon>
                <Avatar name={delegate?.full_name} small />
                <p className="m-0 mt-1 w-full break-words text-[13px] leading-normal text-hmm-ink">{summary}</p>
              </>
            )}
          </div>
          <p className="m-0 flex gap-2.5 text-[12.5px] text-hmm-ink-2">
            <Icon className="mt-0.5 h-4 w-4 flex-none text-hmm-muted">{P.info}</Icon>
            <span>The delegation ends automatically on the end date, or straight away if the delegator is deactivated or either person moves to another club. Every change is recorded in Audit history.</span>
          </p>
        </SheetBody>
        <SheetFooter hint="* Required">
          <button type="button" onClick={onClose} className={BTN_S}>Cancel</button>
          <button type="submit" disabled={isPending} className={BTN_P}>
            <Icon className="h-4 w-4">{P.plus}</Icon>{isPending ? 'Creating…' : 'Create delegation'}
          </button>
        </SheetFooter>
      </FormErrorsProvider>
    </form>
  )
}
