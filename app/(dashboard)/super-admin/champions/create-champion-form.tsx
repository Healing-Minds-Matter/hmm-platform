'use client'

// Add New Champion panel (portal redesign, Dec 2026): the same side sheet as
// Create club. Same fields, checks and server action as before
// (createChampionAction); only the look changed.

import { useActionState, useEffect } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { createChampionAction } from '@/actions/champions'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { formLevelError } from '@/lib/form-errors'
import { BTN_PRIMARY, BTN_SECONDARY, Icon, SI, Sheet, SheetFooter, SheetHeader, SheetSection, TextField } from '../clubs/club-sheet'
import { ClubSelect } from './club-select'

interface Club { id: string; name: string }

export function CreateChampionForm({ clubs, onClose }: { clubs: Club[]; onClose?: () => void }) {
  const router = useRouter()
  const close = onClose ?? (() => router.push('/super-admin/champions'))
  const [state, formAction, isPending] = useActionState(createChampionAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)

  useEffect(() => {
    if (state?.success) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <Sheet>
      <SheetHeader
        badge={<Icon className="h-[22px] w-[22px]">{SI.userPlus}</Icon>}
        title="Add New Champion"
        sub="Create an account and assign a program coordinator to a club."
        onClose={close}
      />

      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex flex-1 flex-col overflow-hidden">
        <FormErrorsProvider value={fe}>
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
            {formLevelError(state) && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
                <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
                <span>{formLevelError(state)}</span>
              </div>
            )}

            <SheetSection id="new-champion-person" title="Champion">
              <TextField name="full_name" label="Full Name" required autoComplete="off" placeholder="e.g. Dr. Marcus Reed, MSW" />
              <TextField name="title" label="Institutional Title" icon={SI.badge} placeholder="e.g. Clinical Coordinator" />
            </SheetSection>

            <SheetSection id="new-champion-contact" title="Contact">
              <TextField name="email" label="Contact Email" type="email" required autoComplete="off" icon={SI.mail} placeholder="e.g. m.reed@healingminds.org" />
              <TextField name="phone" label="Contact Phone" type="tel" icon={SI.phone} placeholder="e.g. +94 77 123 4567" />
            </SheetSection>

            <SheetSection id="new-champion-club" title="Club">
              <ClubSelect clubs={clubs} />
            </SheetSection>

            <p className="m-0 flex items-start gap-2.5 rounded-xl bg-hmm-navy-soft px-3.5 py-3 text-[12.5px] leading-[1.45] text-hmm-ink-2">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-link">{SI.mail}</Icon>
              An invitation and temporary login credentials will be automatically emailed to the champion upon
              creation. Single-club assignment is enforced on activation.
            </p>
          </div>

          <SheetFooter hint="* Required">
            <button type="button" onClick={close} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={isPending || clubs.length === 0} className={BTN_PRIMARY}>
              {!isPending && <Icon className="h-4 w-4">{SI.plus}</Icon>}
              {isPending ? 'Sending Invite…' : 'Create & Send Invite'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>
    </Sheet>
  )
}
