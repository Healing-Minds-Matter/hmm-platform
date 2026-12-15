'use client'

// Create New Club panel (portal redesign, Dec 2026; design: the prototype's
// "Create New Club" side sheet). Same fields, checks and server action as
// before (createClubAction); only the look changed.

import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createClubAction } from '@/actions/clubs'
import { BulkClubUpload } from './bulk-club-upload'
import { DistrictSelect } from './district-select'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { formLevelError } from '@/lib/form-errors'
import { BTN_PRIMARY, BTN_SECONDARY, Icon, SI, Sheet, SheetFooter, SheetHeader, SheetSection, TextField } from './club-sheet'

type Mode = 'single' | 'bulk'

const MODES: { value: Mode; title: string; sub: string; icon: React.ReactNode }[] = [
  { value: 'single', title: 'Single Club', sub: 'One club at a time', icon: SI.club },
  { value: 'bulk', title: 'Bulk CSV Upload', sub: 'Up to 50 clubs', icon: SI.file },
]

export function CreateClubForm({ onClose }: { onClose?: () => void }) {
  const router = useRouter()
  const close = onClose ?? (() => router.push('/super-admin/clubs'))
  const [mode, setMode] = useState<Mode>('single')
  const [state, formAction, isPending] = useActionState(createClubAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  // Values sent back with an error (see createClubAction), so a failed save
  // keeps what was typed instead of clearing the whole form.
  const v = state?.values

  useEffect(() => {
    if (state?.success) close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <Sheet>
      <SheetHeader badge={<Icon className="h-[22px] w-[22px]">{SI.club}</Icon>} title="Create New Club" sub="Set up a new club chapter and designate facility details." onClose={close} />

      <ModePicker value={mode} onChange={setMode} />

      {mode === 'bulk' ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <BulkClubUpload onClose={close} />
        </div>
      ) : (
        <form ref={bindForm} noValidate onSubmit={checkThen()} action={formAction} className="flex flex-1 flex-col overflow-hidden">
          <FormErrorsProvider value={fe}>
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 pb-5 pt-2 max-sm:px-4">
              {formLevelError(state) && (
                <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
                  <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
                  <span>{formLevelError(state)}</span>
                </div>
              )}

              <SheetSection id="new-club-details" title="Club details">
                <TextField name="name" label="Club Name" required placeholder="e.g. Colombo Harbour" defaultValue={v?.name} />
                <TextField name="club_code" label="Club Code / ID" required mono placeholder="e.g. CLB-007" help="Unique identifier — cannot be changed after creation." defaultValue={v?.club_code} />
              </SheetSection>

              <SheetSection id="new-club-location" title="Location">
                <DistrictSelect key={v?.district ?? ''} defaultValue={v?.district} required />
                <TextField name="location" label="Primary Venue & Physical Address" required icon={SI.pin} placeholder="e.g. 12 Galle Rd, Colombo 03" defaultValue={v?.location} />
              </SheetSection>

              <SheetSection id="new-club-contact" title="Contact">
                <TextField name="contact_email" label="Contact Email" type="email" icon={SI.mail} placeholder="e.g. president@club.lk" defaultValue={v?.contact_email} />
                <TextField name="contact_phone" label="Contact Phone" type="tel" icon={SI.phone} placeholder="e.g. +94 77 123 4567" defaultValue={v?.contact_phone} />
              </SheetSection>

              <SheetSection id="new-club-about" title="About">
                <TextField name="description" label="Description" textarea placeholder="e.g. Serves the Colombo harbour area and nearby communities." defaultValue={v?.description} />
              </SheetSection>
            </div>

            <SheetFooter hint="* Required">
              <button type="button" onClick={close} className={BTN_SECONDARY}>Cancel</button>
              <button type="submit" disabled={isPending} className={BTN_PRIMARY}>
                {!isPending && <Icon className="h-4 w-4">{SI.plus}</Icon>}
                {isPending ? 'Creating…' : 'Create Club & Activate'}
              </button>
            </SheetFooter>
          </FormErrorsProvider>
        </form>
      )}
    </Sheet>
  )
}

/** "Single Club" / "Bulk CSV Upload" choice, as two radio cards. */
function ModePicker({ value, onChange }: { value: Mode; onChange: (m: Mode) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const i = MODES.findIndex(m => m.value === value)
    const next = MODES[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + MODES.length) % MODES.length]
    onChange(next.value)
    refs.current[MODES.indexOf(next)]?.focus()
  }
  return (
    <div role="radiogroup" aria-label="How do you want to add clubs?" onKeyDown={onKeyDown} className="grid grid-cols-2 gap-2.5 px-6 pb-3 pt-5 max-sm:grid-cols-1 max-sm:px-4">
      {MODES.map((m, i) => {
        const on = m.value === value
        return (
          <button
            key={m.value}
            ref={el => { refs.current[i] = el }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(m.value)}
            className={`flex min-w-0 items-center gap-2.5 rounded-xl border p-3 text-left transition-[border-color,box-shadow] focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus ${on ? 'border-hmm-amber bg-hmm-surface shadow-[0_0_0_3px_var(--hmm-amber-tint)]' : 'border-hmm-glass-line bg-hmm-subtle hover:border-hmm-ink-2'}`}
          >
            <span className={`grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] ${on ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-ink-2'}`}>
              <Icon className="h-[19px] w-[19px]">{m.icon}</Icon>
            </span>
            <span className="flex min-w-0 flex-col">
              <b className="whitespace-nowrap text-[13.5px] font-semibold text-hmm-ink">{m.title}</b>
              <small className="text-[12px] text-hmm-muted">{m.sub}</small>
            </span>
          </button>
        )
      })}
    </div>
  )
}
