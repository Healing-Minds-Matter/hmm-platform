'use client'

// Reactivate Gatekeeper for Super Admins (portal redesign, Dec 2026; design:
// the prototype's "Reactivate Gatekeeper" side sheet). Same field, checks and
// server action as before (reactivateGatekeeperAction): confirm or change the
// club, then restore access. The Champion portal keeps using
// reactivate-gatekeeper-form.tsx until it is redesigned.

import { useActionState, useEffect, useState } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { reactivateGatekeeperAction } from '@/actions/gatekeepers'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { formLevelError } from '@/lib/form-errors'
import { StatusPill } from '../../../clubs/club-quick-view'
import { BTN_PRIMARY, BTN_SECONDARY, Icon, SI, Sheet, SheetFooter, SheetHeader, SheetSection } from '../../../clubs/club-sheet'
import { ClubSelect } from '../../../champions/club-select'
import { LinkedChampions, type Champion, type Club } from '../../add-gatekeeper-sheet'

interface Gatekeeper { id: string; full_name: string; email: string; club_id: string | null }

const initials = (name: string) => name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

export function ReactivateGatekeeperSheet({
  gatekeeper,
  currentClub,
  activeClubs,
  champions,
  onClose,
  alreadyActive = false,
}: {
  gatekeeper: Gatekeeper
  currentClub: { id: string; name: string; is_active: boolean } | null
  activeClubs: Club[]
  champions: Champion[]
  onClose?: () => void
  /** HMM-574: the person is active (already, or just now by this form). */
  alreadyActive?: boolean
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(`/super-admin/gatekeepers/${gatekeeper.id}`))
  const [state, formAction, isPending] = useActionState(reactivateGatekeeperAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const clubIsInactive = !!currentClub && !currentClub.is_active
  const [clubId, setClubId] = useState(clubIsInactive ? '' : (gatekeeper.club_id ?? ''))

  useEffect(() => {
    if (state?.success) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  // HMM-574: after a reactivation the page re-renders with the person active.
  // The form must stay mounted so the effect above can close the sheet; only
  // someone who was already active when it opened gets this note instead.
  if (alreadyActive && !state?.success) {
    return (
      <Sheet>
        <SheetHeader
          badge={initials(gatekeeper.full_name)}
          badgeMuted
          title="Reactivate Gatekeeper"
          sub={<>{gatekeeper.full_name} · {gatekeeper.email}</>}
          onClose={close}
        />
        <div className="flex flex-1 flex-col gap-4 px-6 py-5 max-sm:px-4">
          <p role="status" className="text-sm text-hmm-ink-2">This gatekeeper is already active.</p>
          <div>
            <button type="button" onClick={close} className="rounded-xl border border-hmm-line px-4 py-2 text-sm font-semibold text-hmm-ink">Close</button>
          </div>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet>
      <SheetHeader
        badge={initials(gatekeeper.full_name)}
        badgeMuted
        title="Reactivate Gatekeeper"
        sub={<>{gatekeeper.full_name} · {gatekeeper.email}</>}
        extra={<StatusPill active={false} inactiveLabel="Inactive" />}
        onClose={close}
      />

      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex flex-1 flex-col overflow-hidden">
        <FormErrorsProvider value={fe}>
          <input type="hidden" name="gatekeeper_id" value={gatekeeper.id} />

          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
            {clubIsInactive && (
              <div role="status" className="flex items-start gap-2.5 rounded-xl border border-hmm-warn/30 bg-hmm-warn-soft px-3.5 py-3 text-[13px] text-hmm-warn">
                <Icon className="mt-px h-4 w-4 flex-none">{SI.warn}</Icon>
                <span><strong>{currentClub.name}</strong> is currently inactive. Assign an active club below before reactivating.</span>
              </div>
            )}
            {formLevelError(state) && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
                <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
                <span>{formLevelError(state)}</span>
              </div>
            )}

            <SheetSection id="reactivate-gatekeeper-club" title="Club assignment">
              <ClubSelect
                clubs={activeClubs.map(c => ({ id: c.id, name: c.club_code ? `${c.name} (${c.club_code})` : c.name }))}
                label="Club Assignment"
                defaultValue={clubId}
                onChange={setClubId}
                help="Confirm or change the club before restoring access."
              />
              <LinkedChampions champions={champions} clubId={clubId} />
            </SheetSection>
          </div>

          <SheetFooter hint="* Required">
            <button type="button" onClick={close} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" disabled={isPending} className={BTN_PRIMARY}>
              {!isPending && <Icon className="h-4 w-4">{SI.refresh}</Icon>}
              {isPending ? 'Reactivating…' : 'Reactivate Gatekeeper'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>
    </Sheet>
  )
}
