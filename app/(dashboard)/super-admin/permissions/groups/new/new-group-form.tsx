'use client'

import { useActionState } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { createGroupAction, type GroupActionState } from '@/actions/permissions'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { SHEET_FORM, SheetBody, SheetFooter, SheetSection } from '@/components/hmm/side-sheet'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { CONTROL, HI, Icon, LABEL } from '@/components/hmm/ui'
import { BTN_P, BTN_S, P } from '../../perm-ui'
import { PERMISSIONS_PATH, SAVED, redirectPath } from '../../permissions-view'

const ERR_FIELD = 'mt-0! text-hmm-err!'

// Create group (portal redesign, HMM-346). On success the server opens the
// new group's page, where members and permissions are set.
export function NewGroupForm({ onClose }: { onClose: () => void }) {
  const showSaved = useSavedMessage()
  const [state, formAction, isPending] = useActionState(async (prev: GroupActionState, fd: FormData) => {
    try {
      return await createGroupAction(prev, fd)
    } catch (e) {
      // Saved = the server opens the new group's page. Any other redirect (e.g. to sign in) isn't a save.
      if (redirectPath(e)?.startsWith(`${PERMISSIONS_PATH}/groups/`)) showSaved(SAVED.groupCreated)
      throw e
    }
  }, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)

  return (
    <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className={SHEET_FORM}>
      <FormErrorsProvider value={fe}>
        <SheetBody>
          {formLevelError(state) && (
            <p role="alert" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{formLevelError(state)}</span>
            </p>
          )}
          <SheetSection title="Group details">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="name" className={LABEL}>Group name <span className="text-hmm-err">*</span></label>
              <input id="name" name="name" type="text" required placeholder="e.g. District coordinators" className={`${CONTROL} h-10 px-3`} />
              <FieldError name="name" className={ERR_FIELD} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="description" className={LABEL}>Description <span className="font-normal text-hmm-muted">(optional)</span></label>
              <textarea id="description" name="description" rows={3} placeholder="e.g. Champions who coordinate several clubs in a district." className={`${CONTROL} px-3 py-2.5`} />
              <FieldError name="description" className={ERR_FIELD} />
            </div>
          </SheetSection>
          <section aria-labelledby="after-create" className="flex flex-col gap-2">
            <h3 id="after-create" className="m-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">After you create it</h3>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {[['1', 'Add members', 'Choose the Champions or Gatekeepers in this group'], ['2', 'Set group permissions', 'Allow or deny permissions for everyone in the group']].map(([n, b, s]) => (
                <li key={n} className="flex items-center gap-3 rounded-[14px] border border-hmm-glass-line bg-hmm-subtle px-3.5 py-3">
                  <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-full bg-hmm-navy-soft text-[12.5px] font-bold text-hmm-link">{n}</span>
                  <span className="flex flex-col"><b className="text-[13px] font-semibold text-hmm-ink">{b}</b><small className="text-[12px] text-hmm-muted">{s}</small></span>
                </li>
              ))}
            </ol>
            <p className="m-0 flex gap-2.5 text-[12.5px] text-hmm-ink-2">
              <Icon className="mt-0.5 h-4 w-4 flex-none text-hmm-muted">{P.info}</Icon>
              <span>If someone is in two groups that disagree, Deny wins. An individual exception still overrides both.</span>
            </p>
          </section>
        </SheetBody>
        <SheetFooter hint="* Required">
          <button type="button" onClick={onClose} className={BTN_S}>Cancel</button>
          <button type="submit" disabled={isPending} className={BTN_P}>
            <Icon className="h-4 w-4">{P.plus}</Icon>{isPending ? 'Creating…' : 'Create group'}
          </button>
        </SheetFooter>
      </FormErrorsProvider>
    </form>
  )
}
