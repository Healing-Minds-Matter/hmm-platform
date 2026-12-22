'use client'

// New / Edit event form of the redesigned Events page (portal redesign, Dec
// 2026, HMM-334), shown in a side sheet. Same field names, labels, limits and
// server calls as today's forms (create-event-form.tsx / edit-event-form.tsx,
// which the Champion portal still uses), so every per-field message stays
// the same: the browser check builds its message from the label ("Event Title
// is required."), and actions/events.ts sends its own per-field messages.
// Only the look is new: grouped sections, type cards, a searchable club
// picker grouped by district. No date rule is added or removed.

import { useActionState, useEffect, useId, useMemo, useRef, useState } from 'react'
import { todayDateString } from '@/lib/org-date'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { createEventAction, updateEventAction } from '@/actions/events'
import { CONTROL, LABEL } from '@/components/hmm/ui'
import { CERTIFICATION_PROGRAMME_EVENT } from './event-type'
import type { EventValues } from './edit-event-form'
import { groupClubsByDistrict } from './sa-events-view'
import { EV_ICON, PRIMARY, RING, SECONDARY, Svg, TYPE_TONE } from './sa-events-parts'

export type SheetClub = { id: string; name: string; inactive?: boolean; district?: string | null }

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

export function Required() {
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

export function SaEventSheetForm({ event, clubs, onClose, formId }: {
  event?: EventValues
  clubs: SheetClub[]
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
            <ClubPicker clubs={clubs} defaultAllClubs={event?.is_all_clubs ?? false} defaultClubIds={event?.club_ids ?? []} />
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

// ── Clubs: all clubs, or chosen clubs from a searchable list ────────────────
// Posts club_scope ('all' | 'selected') and one club_ids per chosen club,
// exactly like events/event-clubs-field.tsx; checked again on the server and
// in the database. Inactive clubs appear only while still chosen (they can be
// kept or removed, not newly picked).
function ClubPicker({ clubs, defaultAllClubs, defaultClubIds }: { clubs: SheetClub[]; defaultAllClubs: boolean; defaultClubIds: string[] }) {
  const id = useId()
  const [allClubs, setAllClubs] = useState(defaultAllClubs)
  const [selected, setSelected] = useState<string[]>(defaultClubIds)
  const [query, setQuery] = useState('')
  const nameById = useMemo(() => Object.fromEntries(clubs.map(c => [c.id, c.name])), [clubs])
  const q = query.trim().toLowerCase()
  const options = clubs.filter(c => (!c.inactive || selected.includes(c.id)) && (!q || c.name.toLowerCase().includes(q) || (c.district ?? '').toLowerCase().includes(q)))
  const groups = groupClubsByDistrict(options)
  const toggle = (cid: string) => setSelected(s => (s.includes(cid) ? s.filter(x => x !== cid) : [...s, cid]))

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
      <legend className={`${LABEL} mb-1.5`}>Assigned Club<Required /></legend>
      <input type="hidden" name="club_scope" value={allClubs ? 'all' : 'selected'} />
      {!allClubs && selected.map(cid => <input key={cid} type="hidden" name="club_ids" value={cid} />)}

      <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-3">
        <span className="flex flex-col gap-0.5">
          <b className="text-[13.5px] font-semibold text-hmm-ink">All clubs</b>
          <small id={`${id}-all`} className={HELP}>The event is for every club.</small>
        </span>
        <input type="checkbox" role="switch" checked={allClubs} onChange={e => setAllClubs(e.target.checked)} aria-describedby={`${id}-all`} className="peer sr-only" />
        <span
          aria-hidden="true"
          className="relative mt-0.5 h-6 w-11 flex-none rounded-full bg-hmm-line-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-hmm-amber peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 peer-focus-visible:outline-hmm-focus"
        />
      </label>

      {!allClubs && (
        <div className="flex flex-col gap-2 rounded-xl border border-hmm-line bg-hmm-surface p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-hmm-ink-2" aria-live="polite">
              {selected.length === 0 ? 'Choose at least one club.' : `${selected.length} selected`}
            </span>
            {selected.length > 0 && (
              <button type="button" onClick={() => setSelected([])} className={`rounded text-[12.5px] font-semibold text-hmm-link hover:underline ${RING}`}>Clear</button>
            )}
          </div>
          {selected.length > 0 && (
            <div role="group" aria-label="Chosen clubs" className="flex flex-wrap gap-1.5">
              {selected.map(cid => (
                <button key={cid} type="button" onClick={() => toggle(cid)} aria-label={`Remove ${nameById[cid] ?? 'club'}`}
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-full bg-hmm-amber-tint px-2.5 py-1 text-[12.5px] font-semibold text-hmm-amber-ink ${RING}`}>
                  <span className="truncate">{nameById[cid] ?? 'Unknown club'}</span><span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          )}
          <label className="flex h-9 items-center gap-2 rounded-[10px] bg-hmm-subtle px-2.5 text-hmm-muted focus-within:outline-2 focus-within:outline-solid focus-within:outline-hmm-focus">
            <Svg className="h-4 w-4 flex-none">{EV_ICON.search}</Svg>
            <span className="sr-only">Search clubs</span>
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search clubs or districts…" className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none" />
          </label>
          <div className="max-h-56 overflow-y-auto pr-1">
            {groups.length === 0 ? (
              <p className="m-0 p-3 text-center text-[12.5px] text-hmm-muted">No clubs match “{query}”.</p>
            ) : groups.map(g => (
              <div key={g.district} role="group" aria-label={g.district}>
                <p aria-hidden="true" className="m-0 px-1 pb-1 pt-2.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-hmm-muted">{g.district}</p>
                {g.clubs.map(c => (
                  <label key={c.id} className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-[13.5px] text-hmm-ink hover:bg-hmm-subtle">
                    <input type="checkbox" checked={selected.includes(c.id)} onChange={() => toggle(c.id)} className="h-4 w-4 flex-none accent-[var(--hmm-amber)]" />
                    <span className="truncate">{c.name}{c.inactive ? ' (inactive)' : ''}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      <FieldError name="club_ids" className={ERR} />
    </fieldset>
  )
}
