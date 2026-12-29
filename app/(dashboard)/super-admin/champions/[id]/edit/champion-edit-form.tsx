'use client'

// Edit Champion panel (portal redesign, Dec 2026): the same side sheet as
// Edit club. Same fields, checks, version check and server action as before
// (updateChampionAction); only the look changed.

import { useActionState, useEffect } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { updateChampionAction } from '@/actions/champions'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { formLevelError } from '@/lib/form-errors'
import { EMAIL_CHANGE_HINT, EmailPendingNotice, PendingEmailNote } from '@/components/email-pending-notice'
import { BTN_PRIMARY, BTN_SECONDARY, Icon, SI, Sheet, SheetFooter, SheetHeader, SheetSection, TextField } from '../../../clubs/club-sheet'
import { ClubSelect } from '../../club-select'

interface Champion {
  id: string
  full_name: string
  email: string
  phone: string | null
  title: string | null
  club_id: string | null
  version: number
}
interface Club { id: string; name: string; paused?: boolean }

const initials = (name: string) => name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

export function ChampionEditForm({
  champion,
  clubs,
  pendingEmail,
  onClose,
}: {
  champion: Champion
  clubs: Club[]
  pendingEmail?: { email: string; expires: string } | null
  onClose?: () => void
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(`/super-admin/champions/${champion.id}`))
  const [state, formAction, isPending] = useActionState(updateChampionAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const clubName = clubs.find(c => c.id === champion.club_id)?.name

  useEffect(() => {
    // An email change waits for the new address to confirm: keep the form open to say so.
    if (state?.success && !state.emailPending) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <Sheet>
      <SheetHeader
        badge={initials(champion.full_name)}
        title="Edit Champion"
        sub={clubName ? <>{champion.full_name} · {clubName}</> : champion.full_name}
        onClose={close}
      />

      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex flex-1 flex-col overflow-hidden">
        <FormErrorsProvider value={fe}>
          <input type="hidden" name="champion_id" value={champion.id} />
          <input type="hidden" name="version" value={champion.version} />

          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
            {state?.conflict && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-warn/30 bg-hmm-warn-soft px-3.5 py-3 text-[13px] text-hmm-warn">
                <Icon className="mt-px h-4 w-4 flex-none">{SI.warn}</Icon>
                <span>
                  This record was updated by another user while you were editing. Please{' '}
                  <button type="button" onClick={() => window.location.reload()} className="font-semibold underline">
                    reload the latest version
                  </button>{' '}
                  and reapply your changes.
                </span>
              </div>
            )}
            {state?.emailPending && <EmailPendingNotice email={state.emailPending} onDone={close} theme="hmm" />}
            {formLevelError(state) && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
                <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
                <span>{formLevelError(state)}</span>
              </div>
            )}

            <SheetSection id="edit-champion-person" title="Champion">
              <TextField name="full_name" label="Full Name" required placeholder="e.g. Dr. Marcus Reed, MSW" defaultValue={champion.full_name} />
              <TextField name="title" label="Institutional Title" icon={SI.badge} placeholder="e.g. Clinical Coordinator" defaultValue={champion.title} />
            </SheetSection>

            <SheetSection id="edit-champion-contact" title="Contact">
              <TextField name="email" label="Contact Email" type="email" required icon={SI.mail} help={EMAIL_CHANGE_HINT} defaultValue={champion.email} />
              {pendingEmail && !state?.emailPending && <PendingEmailNote email={pendingEmail.email} expires={pendingEmail.expires} />}
              <TextField name="phone" label="Contact Phone" type="tel" icon={SI.phone} placeholder="e.g. +94 77 123 4567" defaultValue={champion.phone} />
            </SheetSection>

            <SheetSection id="edit-champion-club" title="Club">
              <ClubSelect clubs={clubs} defaultValue={champion.club_id} help="Changing the club immediately updates this champion’s access and data visibility." />
            </SheetSection>
          </div>

          <SheetFooter hint="* Required">
            <button type="button" onClick={close} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={isPending} className={BTN_PRIMARY}>
              {!isPending && <Icon className="h-4 w-4">{SI.check}</Icon>}
              {isPending ? 'Saving…' : 'Save Changes'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>
    </Sheet>
  )
}
