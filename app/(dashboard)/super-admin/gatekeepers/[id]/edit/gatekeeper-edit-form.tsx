'use client'

// Edit Gatekeeper panel for Super Admins (portal redesign, Dec 2026; design:
// the prototype's "Edit Gatekeeper" side sheet). Same fields, field names,
// checks, version check and server action as before (updateGatekeeperAction);
// only the look changed. "Account status" reuses the existing deactivate
// question and reactivate step. The Champion portal has its own edit form.

import Link from 'next/link'
import { useActionState, useEffect, useRef, useState } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { updateGatekeeperAction } from '@/actions/gatekeepers'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { formLevelError } from '@/lib/form-errors'
import { EMAIL_CHANGE_HINT, EmailPendingNotice, PendingEmailNote } from '@/components/email-pending-notice'
import { StatusPill } from '../../../clubs/club-quick-view'
import { BTN_PRIMARY, BTN_SECONDARY, Icon, SI, Sheet, SheetFooter, SheetHeader, SheetSection, TextField } from '../../../clubs/club-sheet'
import { ClubSelect } from '../../../champions/club-select'
import { LanguageChoice, LinkedChampions, type Champion, type Club } from '../../add-gatekeeper-sheet'
import { GatekeeperDeactivateConfirm } from '../../gatekeeper-deactivate-confirm'

interface Gatekeeper {
  id: string
  full_name: string
  email: string
  phone: string | null
  preferred_language: string
  club_id: string | null
  version: number
  gatekeeper_code: string | null
  is_active: boolean
}

const FORM_ID = 'edit-gatekeeper-form'
const initials = (name: string) => name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

export function GatekeeperEditForm({
  gatekeeper,
  clubs,
  champions,
  pendingEmail,
  onClose,
}: {
  gatekeeper: Gatekeeper
  clubs: Club[]
  champions: Champion[]
  pendingEmail?: { email: string; expires: string } | null
  onClose?: () => void
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(`/super-admin/gatekeepers/${gatekeeper.id}`))
  const [state, formAction, isPending] = useActionState(updateGatekeeperAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const [clubId, setClubId] = useState(gatekeeper.club_id ?? '')
  const [confirmDeactivate, setConfirmDeactivate] = useState(false)
  const deactivateButton = useRef<HTMLButtonElement>(null)
  const cancelDeactivate = () => { setConfirmDeactivate(false); requestAnimationFrame(() => deactivateButton.current?.focus()) }

  useEffect(() => {
    // An email change waits for the new address to confirm: keep the form open to say so.
    if (state?.success && !state.emailPending) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <Sheet>
      <SheetHeader
        badge={initials(gatekeeper.full_name)}
        badgeMuted={!gatekeeper.is_active}
        title="Edit Gatekeeper"
        sub={gatekeeper.gatekeeper_code ? <>{gatekeeper.gatekeeper_code} · {gatekeeper.email}</> : gatekeeper.email}
        extra={<StatusPill active={gatekeeper.is_active} inactiveLabel="Inactive" />}
        onClose={close}
      />

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
        <form id={FORM_ID} ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex flex-col gap-5">
          <FormErrorsProvider value={fe}>
            <input type="hidden" name="gatekeeper_id" value={gatekeeper.id} />
            <input type="hidden" name="version" value={gatekeeper.version} />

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

            <SheetSection id="edit-gatekeeper-person" title="Personal details">
              <TextField name="full_name" label="Full Name" required placeholder="e.g. Kasuni Perera" defaultValue={gatekeeper.full_name} />
              <TextField name="email" label="Email Address" type="email" required icon={SI.mail} help={EMAIL_CHANGE_HINT} defaultValue={gatekeeper.email} />
              {pendingEmail && !state?.emailPending && <PendingEmailNote email={pendingEmail.email} expires={pendingEmail.expires} />}
              <TextField name="phone" label="Phone Number" type="tel" required icon={SI.phone} placeholder="e.g. +94 77 123 4567" defaultValue={gatekeeper.phone} />
              <LanguageChoice defaultValue={gatekeeper.preferred_language} />
            </SheetSection>

            <SheetSection id="edit-gatekeeper-club" title="Club assignment & mentorship">
              <ClubSelect
                clubs={clubs.map(c => ({ id: c.id, name: c.club_code ? `${c.name} (${c.club_code})` : c.name, paused: c.paused }))}
                defaultValue={gatekeeper.club_id}
                onChange={setClubId}
                help="One club per gatekeeper."
              />
              <LinkedChampions champions={champions} clubId={clubId} />
            </SheetSection>

            <p className="m-0 flex items-start gap-2.5 rounded-xl bg-hmm-navy-soft px-3.5 py-3 text-[12.5px] text-hmm-ink-2">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-muted">{SI.info}</Icon>
              <span>Certifications are managed in the Certifications section of the Gatekeeper&apos;s profile.</span>
            </p>
          </FormErrorsProvider>
        </form>

        {/* Outside the edit form: deactivating is its own form and action. */}
        <SheetSection id="edit-gatekeeper-status" title="Account status">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-hmm-line bg-hmm-inset px-3.5 py-3">
            <span aria-hidden="true" className={`h-2.5 w-2.5 flex-none rounded-full ${gatekeeper.is_active ? 'bg-hmm-ok' : 'bg-hmm-muted'}`} />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-[13.5px] font-semibold text-hmm-ink">{gatekeeper.is_active ? 'Active account' : 'Inactive account'}</b>
              <small className="text-[12.5px] text-hmm-muted">
                {gatekeeper.is_active ? 'Can sign in to the mobile app.' : 'Login access is revoked. Records are kept.'}
              </small>
            </span>
            {gatekeeper.is_active ? (
              !confirmDeactivate && (
                <button
                  ref={deactivateButton}
                  type="button"
                  onClick={() => setConfirmDeactivate(true)}
                  className={`${BTN_SECONDARY} h-9! border-hmm-err/40! text-hmm-err! hover:bg-hmm-err-soft!`}
                >
                  Deactivate
                </button>
              )
            ) : (
              // Replace, so closing the reactivate step returns to the page, not here.
              <Link href={`/super-admin/gatekeepers/${gatekeeper.id}/reactivate`} replace className={`${BTN_SECONDARY} h-9!`}>
                <Icon className="h-4 w-4">{SI.refresh}</Icon>
                Reactivate
              </Link>
            )}
          </div>
          {gatekeeper.is_active && confirmDeactivate && (
            <div className="rounded-xl border border-hmm-line bg-hmm-surface p-4">
              <GatekeeperDeactivateConfirm
                gatekeeper={gatekeeper}
                onCancel={cancelDeactivate}
                onDone={close}
              />
            </div>
          )}
        </SheetSection>
      </div>

      <SheetFooter hint="* Required">
        <button type="button" onClick={close} className={BTN_SECONDARY}>Cancel</button>
        <button type="submit" form={FORM_ID} disabled={isPending} className={BTN_PRIMARY}>
          {!isPending && <Icon className="h-4 w-4">{SI.check}</Icon>}
          {isPending ? 'Saving…' : 'Save Changes'}
        </button>
      </SheetFooter>
    </Sheet>
  )
}
