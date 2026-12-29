'use client'

// Fields of the redesigned New / Edit announcement panel (portal redesign,
// Dec 2026, HMM-337). Same field names, rules and server calls as today's
// form parts (announcement-fields.tsx and events/event-clubs-field.tsx, which
// the Champion portal still uses); only the look is new, in light and dark.
//
// Posted fields: club_scope, club_ids (ClubsField); recipient_ids
// (PeopleField); schedule_mode, publish_date, publish_time, expiry_date,
// expiry_time (ScheduleField). Checked again by actions/announcements.ts and
// the database (save_announcement).

import { useEffect, useId, useState, useTransition, type ReactNode } from 'react'
import { FieldError } from '@/components/field-error'
import { countAnnouncementRecipientsAction, listCohortPeopleAction } from '@/actions/announcements'
import { isoToOrgDateTime } from '@/lib/org-date'
import { orgDateOf } from '@/lib/announcement-schedule'
import { CONTROL, LABEL } from '@/components/hmm/ui'
import type { ClubOption } from '@/app/(dashboard)/super-admin/events/event-clubs-field'
import { RING } from './announcement-parts'
import { goLiveText } from './app-preview'

export const ERR = 'mt-0! text-hmm-err!'
export const INPUT = `${CONTROL} h-[42px] px-3`
// ink-2, not muted: muted is under 4.5:1 on the sections' soft background.
const HELP = 'text-[12px] text-hmm-ink-2'
const CHECK = 'h-4 w-4 flex-none accent-[var(--hmm-amber)]'

export function Required() {
  return <span className="text-hmm-err" aria-hidden="true"> *</span>
}

/** One-of-several choice as a row of pill buttons (a radio group). */
export function Choice<T extends string>({ label, hideLabel, value, options, onChange, required, help, dot }: {
  label: string
  /** Name the group for screen readers only. */
  hideLabel?: boolean
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  required?: boolean
  help?: ReactNode
  /** Coloured dot per option (priority). */
  dot?: (v: T) => string
}) {
  const id = useId()
  function onKey(e: React.KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = options[(i + step + options.length) % options.length]
    onChange(next.value)
    ;(e.currentTarget.parentElement?.children[(i + step + options.length) % options.length] as HTMLElement | undefined)?.focus()
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-l`} className={hideLabel ? 'sr-only' : LABEL}>{label}{required && <Required />}</span>
      <div role="radiogroup" aria-labelledby={`${id}-l`} aria-describedby={help ? `${id}-h` : undefined} className="flex flex-wrap gap-2">
        {options.map((o, i) => {
          const on = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(o.value)}
              onKeyDown={e => onKey(e, i)}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] transition-colors ${RING} ${
                on ? 'border-hmm-amber bg-hmm-amber-tint font-semibold text-hmm-amber-ink' : 'border-hmm-line-strong bg-hmm-surface font-medium text-hmm-ink-2 hover:text-hmm-ink'
              }`}
            >
              {dot && <i aria-hidden="true" className={`h-2 w-2 rounded-full ${dot(o.value)}`} />}
              {o.label}
            </button>
          )
        })}
      </div>
      {help && <small id={`${id}-h`} className={HELP}>{help}</small>}
    </div>
  )
}

/** An on/off switch with a label and a help line (a checkbox underneath). */
export function Toggle({ checked, onChange, label, help }: { checked: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  const id = useId()
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span className="flex flex-col gap-0.5">
        <b className="text-[13.5px] font-semibold text-hmm-ink">{label}</b>
        {help && <small id={`${id}-h`} className={HELP}>{help}</small>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} aria-describedby={help ? `${id}-h` : undefined} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative mt-0.5 h-6 w-11 flex-none rounded-full bg-hmm-line-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-hmm-amber peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-offset-2 peer-focus-visible:outline-hmm-focus"
      />
    </label>
  )
}

// ── Which clubs ("Specific clubs") ─────────────────────────────────────────
// "All clubs", or chosen clubs from a searchable list of active clubs (plus
// any inactive club the announcement is already linked to: it can be kept,
// not newly picked).
export function ClubsField({ clubs, defaultAllClubs = false, defaultClubIds = [], onChange }: {
  clubs: ClubOption[]
  defaultAllClubs?: boolean
  defaultClubIds?: string[]
  onChange: (choice: { allClubs: boolean; clubIds: string[] }) => void
}) {
  const [allClubs, setAll] = useState(defaultAllClubs)
  const [selected, setSelected] = useState<string[]>(defaultClubIds)
  const [query, setQuery] = useState('')
  const update = (all: boolean, ids: string[]) => { setAll(all); setSelected(ids); onChange({ allClubs: all, clubIds: ids }) }
  const nameById = Object.fromEntries(clubs.map(c => [c.id, c.name]))
  const q = query.trim().toLowerCase()
  const options = clubs.filter(c => (!c.inactive || selected.includes(c.id)) && (!q || c.name.toLowerCase().includes(q)))
  const toggle = (id: string) => update(false, selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id])

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className={`${LABEL} mb-1.5`}>Clubs<Required /></legend>
      <input type="hidden" name="club_scope" value={allClubs ? 'all' : 'selected'} />
      {!allClubs && selected.map(id => <input key={id} type="hidden" name="club_ids" value={id} />)}
      <Choice
        label="Which clubs"
        hideLabel
        value={allClubs ? 'all' : 'selected'}
        options={[{ value: 'all', label: 'All clubs' }, { value: 'selected', label: 'Chosen clubs' }]}
        onChange={v => update(v === 'all', selected)}
      />
      {!allClubs && (
        <div className="flex flex-col gap-2 rounded-xl border border-hmm-line bg-hmm-surface p-3">
          {selected.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Chosen clubs" role="group">
              {selected.map(id => (
                <button key={id} type="button" onClick={() => toggle(id)} aria-label={`Remove ${nameById[id] ?? 'club'}`}
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-full bg-hmm-amber-tint px-2.5 py-1 text-[12.5px] font-semibold text-hmm-amber-ink ${RING}`}>
                  <span className="truncate">{nameById[id] ?? 'Unknown club'}</span><span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          )}
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search clubs…" aria-label="Search clubs" className={`${CONTROL} h-9 px-3`} />
          <div className="grid max-h-44 grid-cols-2 gap-x-4 gap-y-1.5 overflow-y-auto max-sm:grid-cols-1">
            {options.length === 0 ? (
              <p className="col-span-full m-0 text-[12.5px] text-hmm-ink-2">No clubs match “{query}”.</p>
            ) : options.map(c => (
              <label key={c.id} className="flex min-w-0 items-center gap-2 text-[13.5px] text-hmm-ink">
                <input type="checkbox" checked={selected.includes(c.id)} onChange={() => toggle(c.id)} className={CHECK} />
                <span className="truncate">{c.name}{c.inactive ? ' (inactive)' : ''}</span>
              </label>
            ))}
          </div>
          <small className={HELP}>{selected.length === 0 ? 'Choose at least one club.' : `${selected.length} club${selected.length === 1 ? '' : 's'} chosen.`}</small>
        </div>
      )}
      <FieldError name="club_ids" className={ERR} />
    </fieldset>
  )
}

// ── Specific people inside the chosen clubs (optional) ─────────────────────
type Person = { id: string; full_name: string; role: string; club_id: string }

export type PeopleMode = 'everyone' | 'chosen'

/** Starting choice: chosen people if it was saved that way or has picks. */
export function initialPeopleMode(a?: { recipient_ids?: string[]; for_chosen_people?: boolean }): PeopleMode {
  return a?.for_chosen_people || (a?.recipient_ids?.length ?? 0) > 0 ? 'chosen' : 'everyone'
}

// HMM-W1: "everyone" or "chosen people" is an explicit choice, posted as
// people_mode, so a pick that's no longer valid (or a list that didn't load)
// can never quietly turn a post for chosen people into one for the club.
export function PeopleField({ clubIds, selected, onChange, mode, onModeChange }: {
  clubIds: string[]; selected: string[]; onChange: (ids: string[]) => void
  mode: PeopleMode; onModeChange: (m: PeopleMode) => void
}) {
  const [people, setPeople] = useState<Person[]>([])
  const [loadedFor, setLoadedFor] = useState('')
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [, startTransition] = useTransition()
  const key = [...clubIds].sort().join(',')

  useEffect(() => {
    let live = true
    startTransition(async () => {
      try {
        const list = await listCohortPeopleAction(key ? key.split(',') : [])
        if (!live) return
        setPeople(list)
        setFailed(false)
      } catch {
        if (!live) return
        setPeople([])
        setFailed(true)
      }
      setLoadedFor(key)
    })
    return () => { live = false }
  }, [key])

  // People no longer in the chosen clubs are dropped from the choice.
  const valid = new Set(people.map(p => p.id))
  const chosen = loadedFor === key && !failed ? selected.filter(id => valid.has(id)) : selected
  const q = query.trim().toLowerCase()
  const shown = people.filter(p => !q || p.full_name.toLowerCase().includes(q))
  const toggle = (id: string) => onChange(chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id])

  if (!clubIds.length) return null
  const lost = mode === 'chosen' && loadedFor === key && !failed && selected.length > 0 && chosen.length === 0
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="sr-only">Who in the chosen club{clubIds.length === 1 ? '' : 's'}</legend>
      <input type="hidden" name="people_mode" value={mode} />
      <Choice
        label={`Who in the chosen club${clubIds.length === 1 ? '' : 's'}`}
        value={mode}
        options={[{ value: 'everyone', label: 'Everyone' }, { value: 'chosen', label: 'Only people I pick' }]}
        onChange={onModeChange}
      />
      {mode === 'everyone' ? (
        <small className={HELP}>All active Champions and Gatekeepers in the chosen club{clubIds.length === 1 ? '' : 's'} will receive it.</small>
      ) : (
      <>
      {chosen.map(id => <input key={id} type="hidden" name="recipient_ids" value={id} />)}
      <div className="flex flex-col gap-2 rounded-xl border border-hmm-line bg-hmm-surface p-3">
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search people…" aria-label="Search people" className={`${CONTROL} h-9 px-3`} />
        <div className="grid max-h-44 grid-cols-2 gap-x-4 gap-y-1.5 overflow-y-auto max-sm:grid-cols-1" aria-live="polite">
          {loadedFor !== key ? (
            <p className="col-span-full m-0 text-[12.5px] text-hmm-ink-2">Loading people…</p>
          ) : failed ? (
            <p className="col-span-full m-0 text-[12.5px] text-hmm-err">Couldn’t load the people in these clubs. Check your connection and try again.</p>
          ) : shown.length === 0 ? (
            <p className="col-span-full m-0 text-[12.5px] text-hmm-ink-2">{people.length ? `No one matches “${query}”.` : 'No active Champions or Gatekeepers in the chosen clubs.'}</p>
          ) : shown.map(p => (
            <label key={p.id} className="flex min-w-0 items-center gap-2 text-[13.5px] text-hmm-ink">
              <input type="checkbox" checked={chosen.includes(p.id)} onChange={() => toggle(p.id)} className={CHECK} />
              <span className="truncate">{p.full_name} <span className="text-[12px] text-hmm-ink-2">· {p.role === 'champion' ? 'Champion' : 'Gatekeeper'}</span></span>
            </label>
          ))}
        </div>
        {lost ? (
          <p role="alert" className="m-0 text-[12.5px] text-hmm-err">None of the people picked can receive it any more. Pick someone else, or choose Everyone.</p>
        ) : (
          <small className={HELP}>{chosen.length ? `${chosen.length} ${chosen.length === 1 ? 'person' : 'people'} picked.` : 'Pick at least one person.'}</small>
        )}
      </div>
      </>
      )}
      <FieldError name="recipient_ids" className={ERR} />
    </fieldset>
  )
}

// ── "This announcement will reach N people" ────────────────────────────────
export function RecipientLine({ audience, allClubs, clubIds, recipientIds, nobodyPicked }: { audience: string; allClubs: boolean; clubIds: string[]; recipientIds: string[]; nobodyPicked?: boolean }) {
  const [count, setCount] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const key = JSON.stringify([audience, allClubs, [...clubIds].sort(), [...recipientIds].sort()])

  useEffect(() => {
    let live = true
    const timer = setTimeout(async () => {
      const [a, all, clubs, people] = JSON.parse(key) as [string, boolean, string[], string[]]
      try {
        const r = await countAnnouncementRecipientsAction({ audience: a, allClubs: all, clubIds: clubs, recipientIds: people })
        if (!live) return
        if ('count' in r) { setCount(r.count); setFailed(false) } else setFailed(true)
      } catch {
        if (live) setFailed(true)
      }
    }, 250)
    return () => { live = false; clearTimeout(timer) }
  }, [key])

  const needsClubs = audience === 'specific_clubs' && !allClubs && clubIds.length === 0
  return (
    <p aria-live="polite" className="m-0 rounded-xl bg-hmm-navy-soft px-3 py-2 text-[12.5px] font-medium text-hmm-navy">
      {needsClubs ? 'Choose at least one club to see how many people this reaches.'
        : nobodyPicked ? 'Pick at least one person to send it to.'
        : failed ? 'Couldn’t count the recipients right now.'
        : count === null ? 'Counting recipients…'
        : `This announcement will reach ${count} ${count === 1 ? 'person' : 'people'} (each receives it once).`}
    </p>
  )
}

// ── When it shows: publish now or on a date, and an optional end ───────────
// Sri Lanka time. lib/announcement-schedule.ts checks the same rules on the
// server. Edit: the stored publication moment is kept unless changed.
export function ScheduleField({ publishIso, expiryIso, published }: { publishIso?: string | null; expiryIso?: string | null; published?: boolean }) {
  const now = new Date()
  const today = orgDateOf(now)
  const pub = publishIso ? isoToOrgDateTime(publishIso) : null
  const exp = expiryIso ? isoToOrgDateTime(expiryIso) : null
  const [mode, setMode] = useState<'now' | 'later'>(pub ? 'later' : 'now')
  const [pubDate, setPubDate] = useState(pub?.date ?? '')
  const [pubTime, setPubTime] = useState(pub?.time ?? '')
  const [hasExpiry, setHasExpiry] = useState(!!exp)
  const [expDate, setExpDate] = useState(exp?.date ?? '')
  const [expTime, setExpTime] = useState(exp?.time ?? '')
  // An already-live announcement keeps its (past) date unless changed.
  const minDate = pub && pub.date < today ? pub.date : today
  const timeHelp = pubDate === today ? 'Required today — later than now.' : 'Optional — start of the day if left empty.'

  return (
    <>
      <input type="hidden" name="schedule_mode" value={mode} />
      <Choice
        label="Publish"
        value={mode}
        options={[{ value: 'now', label: 'Right away' }, { value: 'later', label: pub ? 'On this date' : 'On a date' }]}
        onChange={setMode}
      />
      {mode === 'later' && (
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="publish_date" className={LABEL}>Date<Required /></label>
            <input id="publish_date" type="date" name="publish_date" required min={minDate} value={pubDate} onChange={e => setPubDate(e.target.value)} className={INPUT} />
            <FieldError name="publish_date" className={ERR} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="publish_time" className={LABEL}>Time (Sri Lanka){pubDate === today && <Required />}</label>
            <input id="publish_time" type="time" name="publish_time" required={pubDate === today} value={pubTime} onChange={e => setPubTime(e.target.value)} aria-describedby="publish-time-hint" className={INPUT} />
            <FieldError name="publish_time" className={ERR} />
            <small id="publish-time-hint" className={HELP}>{timeHelp}</small>
          </div>
        </div>
      )}
      <Toggle checked={hasExpiry} onChange={setHasExpiry} label="Stop showing it on a date" help="Moves to Expired automatically at that date and time." />
      {hasExpiry && (
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="expiry_date" className={LABEL}>Expiry date<Required /></label>
            <input id="expiry_date" type="date" name="expiry_date" required min={mode === 'later' && pubDate ? pubDate : today} value={expDate} onChange={e => setExpDate(e.target.value)} className={INPUT} />
            <FieldError name="expiry_date" className={ERR} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="expiry_time" className={LABEL}>Time (Sri Lanka)</label>
            <input id="expiry_time" type="time" name="expiry_time" value={expTime} onChange={e => setExpTime(e.target.value)} aria-describedby="expiry-time-hint" className={INPUT} />
            <FieldError name="expiry_time" className={ERR} />
            <small id="expiry-time-hint" className={HELP}>Optional — end of the day if left empty.</small>
          </div>
        </div>
      )}
      <p aria-live="polite" className="m-0 rounded-xl bg-hmm-navy-soft px-3 py-2 text-[12.5px] font-medium text-hmm-navy">
        {goLiveText({
          mode, publishDate: pubDate, publishTime: pubTime, hasExpiry, expiryDate: expDate, expiryTime: expTime,
          existingPublishIso: publishIso, published,
        }, now)}
      </p>
    </>
  )
}
