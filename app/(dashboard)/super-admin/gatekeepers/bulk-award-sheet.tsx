'use client'

// "Add to several people" for Super Admins (portal redesign, Dec 2026; design:
// the prototype's "Add certification to several Gatekeepers" side sheet).
// Same fields, field names, rules and server action as before
// (addCertificateToManyAction via useBulkAward); only the look changed. The
// Champion portal keeps the popup in components/certifications/bulk-award-button.tsx.

import { useState, type ReactNode } from 'react'
import { ModalOverlay } from '@/components/modal-overlay'
import { useBulkAward, type BulkPerson } from '@/components/certifications/bulk-award-button'
import { formatCertDate, lastAwardDate } from '@/lib/certification-types'
import { FORMAT_LABEL, type CertificateFormat } from '@/lib/certificates'
import type { AwardableType } from '@/lib/certifications.server'
import { BTN_PRIMARY, BTN_SECONDARY, CONTROL, Icon, LABEL, Required, SI, Sheet, SheetFooter, SheetHeader, SheetSection } from '../clubs/club-sheet'

const PEOPLE = <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>
const SEARCH = <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>
const SHIELD = <><path d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>
const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`
const SELECT = `${CONTROL} h-[42px] cursor-pointer appearance-none bg-[length:12px] bg-[right_13px_center] bg-no-repeat pl-3 pr-[34px] [&_option]:text-hmm-ink`
const LINK = 'text-[12.5px] font-semibold text-hmm-link hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'
const FORM_ID = 'bulk-award-form'

const initials = (name: string) => name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

type Props = {
  people: BulkPerson[]
  types: AwardableType[]
  clubs: { id: string; name: string }[]
  today: string
}

/** The list page's "Add to several people" button and its side sheet. */
export function BulkAwardSheetButton({ className, label, ...props }: Props & { className: string; label: ReactNode }) {
  const [open, setOpen] = useState(false)
  // Remount the form each time so a finished batch doesn't linger.
  const [round, setRound] = useState(0)
  const close = () => setOpen(false)
  return (
    <>
      <button type="button" onClick={() => { setRound(r => r + 1); setOpen(true) }} className={className}>
        {label}
      </button>
      {open && (
        <ModalOverlay onClose={close} variant="sheet" maxWidth={560}>
          <BulkAwardSheet key={round} {...props} onClose={close} />
        </ModalOverlay>
      )}
    </>
  )
}

function BulkAwardSheet({ people, types, clubs, today, onClose }: Props & { onClose: () => void }) {
  const {
    state, pending, onSubmit, typeId, setTypeId, date, setDate, format, setFormat, club, setClub,
    search, setSearch, picked, type, expiry, shown, toggle, setShown,
  } = useBulkAward({ people, types, clubs, initialClub: '', allClubs: true })
  const header = (
    <SheetHeader
      badge={<Icon className="h-[22px] w-[22px]">{PEOPLE}</Icon>}
      title="Add certification to several Gatekeepers"
      sub="One type and date for everyone at a training session."
      onClose={onClose}
    />
  )

  if (state?.done) {
    const ok = state.done.filter(d => d.ok).length
    return (
      <Sheet>
        {header}
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-5 max-sm:px-4">
          <p role="status" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-ok/35 bg-hmm-ok-soft px-3.5 py-3 text-[13px] text-hmm-ink">
            <Icon className="mt-px h-4 w-4 flex-none text-hmm-ok">{SI.check}</Icon>
            <span>
              <b className="font-semibold">Certifications added</b>: {ok} of {state.done.length}
              {type ? ` (${type.name}, ${formatCertDate(date)})` : ''}.
            </span>
          </p>
          <ul className="m-0 flex list-none flex-col rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-0">
            {state.done.map((d, i) => (
              <li key={i} className="flex items-center justify-between gap-3 border-b border-hmm-line px-4 py-2.5 text-[13px] last:border-0">
                <span className="min-w-0 break-words font-medium text-hmm-ink">{d.name}</span>
                <span className={`text-right ${d.ok ? 'text-hmm-ok' : 'text-hmm-err'}`}>{d.ok ? (d.note ?? 'Added') : d.note}</span>
              </li>
            ))}
          </ul>
        </div>
        <SheetFooter hint="">
          <button type="button" autoFocus onClick={onClose} className={BTN_PRIMARY}>Done</button>
        </SheetFooter>
      </Sheet>
    )
  }

  return (
    <Sheet>
      {header}
      <form id={FORM_ID} onSubmit={onSubmit} className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
        {state?.error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
            <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
            <span>{state.error}</span>
          </div>
        )}

        <SheetSection id="bulk-award-cert" title="Certification">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="bulk-type" className={LABEL}>Certification type<Required /></label>
            <select id="bulk-type" name="type_id" value={typeId} onChange={e => setTypeId(e.target.value)} required style={{ backgroundImage: CHEVRON }} className={SELECT}>
              <option value="">Choose a type…</option>
              {types.map(t => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3.5 max-sm:grid-cols-1">
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor="bulk-date" className={LABEL}>Date achieved<Required /></label>
              <input
                id="bulk-date" type="date" name="achieved_on" value={date} required
                max={lastAwardDate(type, today)} min={type?.offered_from}
                onChange={e => setDate(e.target.value)}
                className={`${CONTROL} h-[42px] px-3`}
              />
            </div>
            <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
              <legend className={`${LABEL} mb-1.5 p-0`}>Format</legend>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-hmm-line-strong bg-hmm-surface p-1">
                {(Object.keys(FORMAT_LABEL) as CertificateFormat[]).map(f => (
                  <label key={f} className="relative">
                    <input type="radio" name="format" value={f} checked={format === f} onChange={() => setFormat(f)} className="peer sr-only" />
                    <span className="flex h-[32px] cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-1.5 text-[13px] font-medium text-hmm-ink-2 transition-colors hover:bg-hmm-subtle peer-checked:bg-hmm-amber-tint peer-checked:font-semibold peer-checked:text-hmm-amber-ink peer-focus-visible:outline-2 peer-focus-visible:outline-hmm-focus">
                      {FORMAT_LABEL[f]}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          {type && (type.validity_value == null || expiry) && (
            <p className="m-0 flex items-center gap-2 rounded-xl bg-hmm-ok-soft px-3.5 py-2.5 text-[12.5px] font-medium text-hmm-ok">
              <Icon className="h-4 w-4 flex-none">{SHIELD}</Icon>
              {type.validity_value == null ? 'Lifetime (no expiry)' : `Valid until ${formatCertDate(expiry)}`}
            </p>
          )}
        </SheetSection>

        <SheetSection id="bulk-award-people" title="Who attended">
          <div className="flex items-center justify-between gap-3">
            <span className={LABEL}>Gatekeepers<Required /></span>
            <span aria-live="polite" className="rounded-full bg-hmm-amber-tint px-2.5 py-0.5 text-[12px] font-semibold text-hmm-amber-ink">{picked.size} selected</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 max-sm:grid-cols-1">
            <div className="relative flex items-center">
              <Icon className="pointer-events-none absolute left-3 h-4 w-4 text-hmm-muted">{SEARCH}</Icon>
              <input type="search" aria-label="Search Gatekeepers" placeholder="Search by name or ID" value={search} onChange={e => setSearch(e.target.value)} className={`${CONTROL} h-[42px] pl-[36px] pr-3`} />
            </div>
            <select aria-label="Club" value={club} onChange={e => setClub(e.target.value)} style={{ backgroundImage: CHEVRON }} className={SELECT}>
              <option value="">All clubs</option>
              {clubs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="flex gap-4">
            <button type="button" onClick={() => setShown(true)} disabled={!shown.length} className={LINK}>Select all shown</button>
            <button type="button" onClick={() => setShown(false)} disabled={!shown.some(p => picked.has(p.id))} className={LINK}>Clear shown</button>
          </div>
          <div className="max-h-[300px] overflow-y-auto rounded-xl border border-hmm-line bg-hmm-surface">
            {shown.length === 0 ? (
              <p className="m-0 px-4 py-5 text-center text-[13px] text-hmm-muted">No active Gatekeepers{club ? ' in this club' : ''}{search.trim() ? ' match this search' : ''}.</p>
            ) : shown.map(p => (
              <label key={p.id} className="flex cursor-pointer items-center gap-3 border-b border-hmm-line px-3.5 py-2.5 last:border-0 hover:bg-hmm-subtle">
                <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 flex-none accent-hmm-amber" />
                <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-full bg-hmm-navy-soft text-[11.5px] font-bold text-hmm-ink-2">{initials(p.name)}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-[13.5px] font-semibold text-hmm-ink">{p.name}</b>
                  <small className="truncate text-[12px] text-hmm-muted">{[p.code, p.clubName].filter(Boolean).join(' · ')}</small>
                </span>
              </label>
            ))}
          </div>
          {/* Ticked people from other clubs or searches stay selected. */}
          {[...picked].map(id => <input key={id} type="hidden" name="holder_ids" value={id} />)}
          <p className="m-0 text-[12px] text-hmm-muted">Anyone who already holds this type has it renewed, if the new date is later.</p>
        </SheetSection>
      </form>
      <SheetFooter hint="* Required">
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        <button type="submit" form={FORM_ID} disabled={pending || picked.size === 0} className={BTN_PRIMARY}>
          {!pending && <Icon className="h-4 w-4">{SI.check}</Icon>}
          {pending ? 'Adding…' : picked.size === 0 ? 'Add certification' : `Add to ${picked.size} ${picked.size === 1 ? 'person' : 'people'}`}
        </button>
      </SheetFooter>
    </Sheet>
  )
}
