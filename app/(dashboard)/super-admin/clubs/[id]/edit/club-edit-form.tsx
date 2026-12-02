'use client'

// Edit Club Details panel (portal redesign, Dec 2026; design: the prototype's
// edit side sheet). Same fields, checks and server action as before
// (updateClubAction); only the look changed. Pausing and reactivating stay on
// the club page and the quick view.

import { useActionState, useEffect } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { updateClubAction } from '@/actions/clubs'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { formLevelError } from '@/lib/form-errors'
import { DistrictSelect } from '../../district-select'
import { StatusPill } from '../../club-quick-view'
import { BTN_PRIMARY, BTN_SECONDARY, Icon, LABEL, SI, Sheet, SheetFooter, SheetHeader, SheetSection, TextField } from '../../club-sheet'

interface Club {
  id: string
  club_code: string | null
  name: string
  location: string
  district: string | null
  description: string | null
  contact_email: string | null
  contact_phone: string | null
  is_active: boolean
}

const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

export function ClubEditForm({ club, onClose }: { club: Club; onClose?: () => void }) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(`/super-admin/clubs/${club.id}`))
  const [state, formAction, isPending] = useActionState(updateClubAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const isActive = club.is_active

  useEffect(() => {
    if (state?.success) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <Sheet>
      <SheetHeader
        badge={initials(club.name)}
        badgeMuted={!isActive}
        title="Edit Club Details"
        sub={<>{club.club_code ?? '—'} · {club.name}</>}
        extra={<StatusPill active={isActive} />}
        onClose={close}
      />

      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex flex-1 flex-col overflow-hidden">
        <FormErrorsProvider value={fe}>
          <input type="hidden" name="club_id" value={club.id} />

          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
            {formLevelError(state) && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
                <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
                <span>{formLevelError(state)}</span>
              </div>
            )}

            <SheetSection id="edit-club-details" title="Club details">
              <TextField name="name" label="Club Name" required placeholder="e.g. Colombo Harbour" defaultValue={club.name} />
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className={LABEL}>Club Code / ID</span>
                <div className="flex h-[42px] items-center gap-2.5 rounded-xl border border-dashed border-hmm-line-strong bg-hmm-subtle px-3 text-[14px] text-hmm-ink-2">
                  <Icon className="h-[15px] w-[15px] text-hmm-muted">{SI.lock}</Icon>
                  <span className="font-mono">{club.club_code ?? '—'}</span>
                </div>
                <small className="text-[12px] text-hmm-muted">Club codes can’t be changed after creation.</small>
              </div>
            </SheetSection>

            <SheetSection id="edit-club-location" title="Location">
              <DistrictSelect defaultValue={club.district} required={false} />
              <TextField name="location" label="Primary Venue & Physical Address" required icon={SI.pin} placeholder="e.g. 12 Galle Rd, Colombo 03" defaultValue={club.location} />
            </SheetSection>

            <SheetSection id="edit-club-contact" title="Contact">
              <TextField name="contact_email" label="Contact Email" type="email" icon={SI.mail} placeholder="e.g. president@club.lk" defaultValue={club.contact_email} />
              <TextField name="contact_phone" label="Contact Phone" type="tel" icon={SI.phone} placeholder="e.g. +94 77 123 4567" defaultValue={club.contact_phone} />
            </SheetSection>

            <SheetSection id="edit-club-about" title="About">
              <TextField name="description" label="Description" textarea placeholder="e.g. Serves the Colombo harbour area and nearby communities." defaultValue={club.description} />
            </SheetSection>

            <section aria-labelledby="edit-club-status">
              <h3 id="edit-club-status" className="m-0 mb-2 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted">Operational Status</h3>
              <div className="flex items-center gap-3.5 rounded-2xl border border-hmm-glass-line bg-hmm-subtle px-4 py-3.5">
                <span
                  aria-hidden="true"
                  className={`h-3 w-3 flex-none rounded-full ${isActive ? 'bg-hmm-teal shadow-[0_0_0_5px_rgba(13,130,117,.16)]' : 'bg-hmm-chart-none shadow-[0_0_0_5px_var(--hmm-subtle)]'}`}
                />
                <span className="flex min-w-0 flex-col">
                  <b className="text-[14px] font-semibold text-hmm-ink">{isActive ? 'Status: Active' : 'Status: Paused'}</b>
                  <small className="text-[12.5px] text-hmm-ink-2">
                    {isActive
                      ? 'Operational for gatekeeper certification and club activity.'
                      : 'Not currently operational — Champion and Gatekeeper access is paused.'}
                  </small>
                </span>
              </div>
              <p className="m-0 mt-2.5 flex items-start gap-2 text-[12.5px] text-hmm-muted">
                <Icon className="mt-px h-[15px] w-[15px] flex-none">{SI.info}</Icon>
                {isActive
                  ? 'Pausing a club stops its members’ access while keeping all its records. Use Pause club on the club page.'
                  : 'Reactivating gives access back only to members who were paused with the club. Use Reactivate club on the club page.'}
              </p>
            </section>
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
