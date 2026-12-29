'use client'

// The Champion's New / Edit event form (redesign task 11), shown in a side
// sheet: a copy of the Super Admin form (sa-event-sheet-form.tsx) with the
// club part as today's Champion form has it: their own club, read-only, sent
// as club_scope=selected and club_ids=<own club> (events/event-clubs-field.tsx
// does the same). Same field names, labels, limits and server calls
// (createEventAction / updateEventAction), so every message stays the same;
// the server and the database check the club again. No date rule is added
// or removed.

import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { todayDateString } from '@/lib/org-date'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { createEventAction, updateEventAction } from '@/actions/events'
import { CONTROL, LABEL } from '@/components/hmm/ui'
import { CERTIFICATION_PROGRAMME_EVENT } from '@/app/(dashboard)/super-admin/events/event-type'
import type { EventValues } from '@/app/(dashboard)/super-admin/events/edit-event-form'
import { EV_ICON, PRIMARY, RING, SECONDARY, Svg, TYPE_TONE } from './events-parts'

export type OwnClub = { id: string; name: string }

const INPUT = `${CONTROL} h-[42px] px-3`
const ERR = 'mt-0! text-hmm-err!'
const HELP = 'text-[12px] text-hmm-muted'

// Same captions as today's form.
const TYPE_CARDS = [
  { value: CERTIFICATION_PROGRAMME_EVENT, label: 'Certification Programme', caption: 'Certification training' },
  { value: 'awareness_program', label: 'Awareness', caption: 'Campus campaigns' },
  { value: 'workshop', label: 'Workshop', caption: 'Clinical & coping labs' },
  { value: 'other', label: 'Other', caption: 'Anything else' },
]

// A new event starts on today's date in Sri Lanka. (A UTC date would still
// be yesterday between midnight and 05:30 in Sri Lanka.)
function todayInputValue() {
  return todayDateString()
}

function Required() {
  return <span className="text-hmm-err" aria-hidden="true"> *</span>
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3.5 rounded-2xl border border-hmm-line bg-hmm-surface p-4">
      <h3 id={id} className="m-0 flex items-center gap-2 border-b border-hmm-line pb-3 font-[family-name:var(--font-inter)]! text-[11.5px] font-bold! uppercase tracking-[0.08em]! text-hmm-muted">
        <Svg className="h-4 w-4 text-hmm-navy">{icon}</Svg>{title}
      </h3>
      {children}
    </section>
  )
}

function Field({ id, label, required, children, hint }: { id: string; label: string; required?: boolean; children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>{label}{required && <Required />}</label>
      {children}
      <FieldError name={id} className={ERR} />
      {hint && <small id={`${id}-hint`} className={HELP}>{hint}</small>}
    </div>
  )
}

export function ChampionEventSheetForm({ event, ownClub, onClose, formId }: {
  event?: EventValues
  ownClub: OwnClub
  onClose: () => void
  formId: string
}) {
  const editing = !!event
  const [state, formAction, isPending] = useActionState(editing ? updateEventAction : createEventAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const [type, setType] = useState(event?.type ?? CERTIFICATION_PROGRAMME_EVENT)

  useEffect(() => {
    if (state?.success) onClose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <form id={formId} ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex min-h-0 flex-1 flex-col">
      <FormErrorsProvider value={fe}>
        {event && <input type="hidden" name="event_id" value={event.id} />}
        <input type="hidden" name="type" value={type} />

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-hmm-subtle px-6 py-5 max-sm:px-4">
          {formLevelError(state) && (
            <p role="alert" className="m-0 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">{formLevelError(state)}</p>
          )}

          <Section title="Event details" icon={EV_ICON.info}>
            <Field id="title" label="Event Title" required>
              <input id="title" name="title" type="text" required autoComplete="off" defaultValue={event?.title} placeholder="e.g., Gatekeeper Certification — Cohort #5" className={INPUT} />
            </Field>
            <TypeCards value={type} onChange={setType} />
            {type === 'other' && (
              <Field id="type_description" label="Describe the event type" required hint="Up to 120 characters.">
                <input id="type_description" name="type_description" type="text" required maxLength={120} autoComplete="off" defaultValue={event?.type_description ?? ''} placeholder="e.g. Parent information evening" aria-describedby="type_description-hint" className={INPUT} />
              </Field>
            )}
          </Section>

          <Section title="Date & time" icon={EV_ICON.cal}>
            <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
              <Field id="event_date" label="Event Date" required>
                <input id="event_date" name="event_date" type="date" required defaultValue={event?.event_date ?? todayInputValue()} className={INPUT} />
              </Field>
              <Field id="start_time" label="Start Time" required>
                <input id="start_time" name="start_time" type="time" required defaultValue={event?.start_time} className={INPUT} />
              </Field>
              <Field id="end_time" label="End Time">
                <input id="end_time" name="end_time" type="time" defaultValue={event?.end_time} className={INPUT} />
              </Field>
            </div>
            <small className={HELP}>Sri Lanka time.</small>
          </Section>

          <Section title="Club & facilitator" icon={EV_ICON.people}>
            <OwnClubRow club={ownClub} />
            <Field id="facilitator" label="Primary Facilitator" required>
              <input id="facilitator" name="facilitator" type="text" required autoComplete="off" defaultValue={event?.facilitator} placeholder="e.g., Dr. Elena Vance" className={INPUT} />
            </Field>
          </Section>

          <Section title="Location" icon={EV_ICON.pin}>
            <Field id="venue" label="Venue / Location" required>
              <input id="venue" name="venue" type="text" required autoComplete="off" defaultValue={event?.venue} placeholder="e.g., North Ridge Annex Rm 204" className={INPUT} />
            </Field>
            <Field id="virtual_link" label="Link">
              <input id="virtual_link" name="virtual_link" type="text" autoComplete="off" defaultValue={event?.virtual_link} placeholder="e.g., Zoom #842-109" className={INPUT} />
            </Field>
          </Section>

          <Section title="Capacity & description" icon={EV_ICON.note}>
            <Field id="max_participants" label="Maximum Participants" hint="Optional. Leave empty for no limit.">
              <input id="max_participants" name="max_participants" type="number" min={1} autoComplete="off" defaultValue={event?.max_participants} placeholder="Optional" aria-describedby="max_participants-hint" className={INPUT} />
            </Field>
            <Field id="description" label="Description & Objectives">
              <textarea id="description" name="description" rows={4} defaultValue={event?.description} placeholder="What the event covers and who it is for…" className={`${CONTROL} px-3 py-2.5`} />
            </Field>
          </Section>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-hmm-line bg-hmm-surface px-6 py-4 max-sm:px-4 max-sm:[&>button]:flex-1">
          <span className="flex-1 text-[12px] text-hmm-muted max-sm:hidden"><span className="text-hmm-err" aria-hidden="true">*</span> Required</span>
          <button type="button" onClick={onClose} className={SECONDARY}>Cancel</button>
          <button type="submit" disabled={isPending} className={PRIMARY}>
            <Svg className="h-4 w-4">{editing ? EV_ICON.check : EV_ICON.send}</Svg>
            {isPending ? (editing ? 'Saving…' : 'Scheduling…') : (editing ? 'Save Changes' : 'Schedule Event')}
          </button>
        </div>
      </FormErrorsProvider>
    </form>
  )
}

// ── Event type: four cards, a radio group ──────────────────────────────────
function TypeCards({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  function onKey(e: React.KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (i + step + TYPE_CARDS.length) % TYPE_CARDS.length
    onChange(TYPE_CARDS[next].value)
    refs.current[next]?.focus()
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-l`} className={LABEL}>Event Type<Required /></span>
      <div role="radiogroup" aria-labelledby={`${id}-l`} className="grid grid-cols-4 gap-2.5 max-sm:grid-cols-2">
        {TYPE_CARDS.map((t, i) => {
          const on = t.value === value
          return (
            <button
              key={t.value}
              ref={el => { refs.current[i] = el }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(t.value)}
              onKeyDown={e => onKey(e, i)}
              className={`flex min-w-0 flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${RING} ${
                on ? 'border-hmm-amber bg-hmm-amber-tint shadow-[0_0_0_3px_var(--hmm-amber-tint)]' : 'border-hmm-line-strong bg-hmm-surface hover:border-hmm-ink-2'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <i aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${TYPE_TONE[t.value].dot}`} />
                <b className="text-[12.5px] font-bold text-hmm-ink">{t.label}</b>
              </span>
              <span className="text-[11.5px] text-hmm-muted">{t.caption}</span>
            </button>
          )
        })}
      </div>
      <FieldError name="type" className={ERR} />
    </div>
  )
}

// ── Club: the Champion's own club, read-only (as today) ───────────────────
function OwnClubRow({ club }: { club: OwnClub }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className={LABEL}>Assigned Club</span>
      <input type="hidden" name="club_scope" value="selected" />
      <input type="hidden" name="club_ids" value={club.id} />
      <div className="flex min-h-[42px] items-center gap-2 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-2">
        <Svg className="h-4 w-4 flex-none text-hmm-muted">{EV_ICON.club}</Svg>
        <span className="min-w-0 break-words text-[13.5px] font-semibold text-hmm-ink">{club.name}</span>
        <span className="ml-auto flex-none text-[11.5px] text-hmm-muted">Your club</span>
      </div>
      <FieldError name="club_ids" className={ERR} />
    </div>
  )
}
