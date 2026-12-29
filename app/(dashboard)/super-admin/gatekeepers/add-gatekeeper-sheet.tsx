'use client'

// Add New Gatekeeper panel for Super Admins (portal redesign, Dec 2026;
// design: the prototype's "Add New Gatekeeper" side sheet). Same fields,
// field names, checks and server actions as before (createGatekeeperAction,
// createGatekeepersBulkAction); only the look changed. The Champion portal
// keeps its own version (create-gatekeeper-form.tsx) until it is redesigned.

import { useActionState, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { createGatekeeperAction } from '@/actions/gatekeepers'
import { FieldError } from '@/components/field-error'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { expiryFor } from '@/lib/certificates'
import { formatCertDate, lastAwardDate } from '@/lib/certification-types'
import type { AwardableType } from '@/lib/certifications.server'
import { BULK_UPLOAD_MAX_ROWS } from '@/lib/csv'
import { formLevelError } from '@/lib/form-errors'
import { todayDateString } from '@/lib/org-date'
import { BTN_PRIMARY, BTN_SECONDARY, CONTROL, Icon, LABEL, SI, Sheet, SheetFooter, SheetHeader, SheetSection, TextField } from '../clubs/club-sheet'
import { ClubSelect } from '../champions/club-select'
import { BulkGatekeeperUpload } from './bulk-gatekeeper-upload'
import { languageOptions } from './gatekeeper-languages'

export interface Club { id: string; name: string; club_code: string | null; paused?: boolean }
export interface Champion { id: string; full_name: string; club_id: string | null }

type Mode = 'single' | 'bulk'
type CertDraft = { key: number; typeId: string; date: string }

const GK = <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>
const ID = <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16a3 3 0 0 1 6 0M15 10h3M15 14h3" /></>

const MODES: { value: Mode; title: string; sub: string; icon: ReactNode }[] = [
  { value: 'single', title: 'Single Gatekeeper', sub: 'One person at a time', icon: SI.userPlus },
  { value: 'bulk', title: 'Bulk CSV Upload', sub: `Up to ${BULK_UPLOAD_MAX_ROWS}`, icon: SI.file },
]

const SEND_LATER_DONE =
  'Gatekeeper registered. No email has been sent yet. When they’re ready, open their page and press “Resend welcome email”: it emails them a link to set their own password.'

const ALERT_ERR = 'flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err'
const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`

export function AddGatekeeperSheet({ clubs, champions, certTypes, onClose }: {
  clubs: Club[]
  champions: Champion[]
  /** Types the user may add (null: no permission to add certifications). */
  certTypes: AwardableType[] | null
  onClose?: () => void
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push('/super-admin/gatekeepers'))
  const [mode, setMode] = useState<Mode>('single')

  return (
    <Sheet>
      <SheetHeader badge={<Icon className="h-[22px] w-[22px]">{GK}</Icon>} title="Add New Gatekeeper" sub="Onboard a community gatekeeper to a regional club." onClose={close} />
      <ModePicker value={mode} onChange={setMode} />
      <div className="flex flex-1 flex-col overflow-hidden">
        {mode === 'bulk'
          ? <BulkGatekeeperUpload clubs={clubs} onClose={close} />
          : <SingleGatekeeper clubs={clubs} champions={champions} certTypes={certTypes} onClose={close} />}
      </div>
    </Sheet>
  )
}

function SingleGatekeeper({ clubs, champions, certTypes, onClose }: {
  clubs: Club[]; champions: Champion[]; certTypes: AwardableType[] | null; onClose: () => void
}) {
  const [state, formAction, isPending] = useActionState(createGatekeeperAction, null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const submit = useSubmitWithoutReset(formAction)
  const [clubId, setClubId] = useState('')
  const [certRows, setCertRows] = useState<CertDraft[]>([])
  const today = todayDateString()

  useEffect(() => {
    // "Send later" (no welcome email yet) and certificate warnings stay open
    // so the creator can read what to do next.
    if (state?.success && !state.inviteDeferred && !state.warning) onClose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  if (state?.success && (state.inviteDeferred || state.warning)) {
    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-5 max-sm:px-4">
          {state.warning && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-warn/40 bg-hmm-warn-soft px-3.5 py-3 text-[13px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-amber-ink">{SI.warn}</Icon>
              <span>{state.warning}</span>
            </div>
          )}
          {state.inviteDeferred && (
            <p role="status" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-ok/35 bg-hmm-ok-soft px-3.5 py-3 text-[13px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-ok">{SI.check}</Icon>
              <span>{SEND_LATER_DONE}</span>
            </p>
          )}
        </div>
        <SheetFooter hint="">
          <button type="button" autoFocus onClick={onClose} className={BTN_PRIMARY}>Done</button>
        </SheetFooter>
      </div>
    )
  }

  return (
    <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex flex-1 flex-col overflow-hidden">
      <FormErrorsProvider value={fe}>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 pb-5 pt-2 max-sm:px-4">
          {formLevelError(state) && (
            <div role="alert" className={ALERT_ERR}>
              <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon>
              <span>{formLevelError(state)}</span>
            </div>
          )}

          <SheetSection id="new-gatekeeper-person" title="Personal details">
            <TextField name="full_name" label="Full Name" required autoComplete="off" placeholder="e.g. Kasuni Perera" />
            <TextField name="email" label="Email Address" type="email" required autoComplete="off" icon={SI.mail} placeholder="e.g. kasuni.perera@gmail.com" />
            <TextField name="phone" label="Phone Number" type="tel" required autoComplete="off" icon={SI.phone} placeholder="e.g. +94 77 123 4567" />
            <LanguageChoice />
          </SheetSection>

          <SheetSection id="new-gatekeeper-club" title="Club assignment & mentorship">
            <ClubSelect clubs={clubs.map(c => ({ id: c.id, name: c.club_code ? `${c.name} (${c.club_code})` : c.name }))} onChange={setClubId} help="One club per gatekeeper." />
            <LinkedChampions champions={champions} clubId={clubId} />
          </SheetSection>

          <SheetSection id="new-gatekeeper-certs" title="Certifications (optional)">
            {certTypes === null ? (
              <p className="m-0 text-[12.5px] text-hmm-muted">You don&apos;t have permission to add certifications.</p>
            ) : certTypes.length === 0 ? (
              <p className="m-0 text-[12.5px] text-hmm-muted">There are no active certification types yet.</p>
            ) : (
              <>
                <p className="m-0 text-[12.5px] text-hmm-muted">The format and attachments can be added later from their profile.</p>
                {certRows.map((row, i) => {
                  const type = certTypes.find(t => t.id === row.typeId)
                  const expiry = type && row.date ? expiryFor(row.date, type.validity_value, type.validity_unit) : null
                  const update = (patch: Partial<CertDraft>) => setCertRows(rows => rows.map(r => (r.key === row.key ? { ...r, ...patch } : r)))
                  return (
                    <div key={row.key} className="flex flex-col gap-2 rounded-xl border border-hmm-line bg-hmm-surface p-3">
                      <div className="grid grid-cols-[minmax(0,1fr)_150px_36px] items-end gap-2.5 max-sm:grid-cols-[minmax(0,1fr)_36px]">
                        <div className="flex min-w-0 flex-col gap-1.5">
                          <label htmlFor={`cert_type_${row.key}`} className={LABEL}>Certification {i + 1}</label>
                          <select
                            id={`cert_type_${row.key}`} name="cert_type_id" value={row.typeId} required
                            onChange={e => update({ typeId: e.target.value })}
                            style={{ backgroundImage: CHEVRON }}
                            className={`${CONTROL} h-[42px] cursor-pointer appearance-none bg-[length:12px] bg-[right_13px_center] bg-no-repeat pl-3 pr-[34px] [&_option]:text-hmm-ink`}
                          >
                            <option value="">Choose a type…</option>
                            {certTypes.map(t => (
                              <option key={t.id} value={t.id} disabled={certRows.some(r => r.key !== row.key && r.typeId === t.id)}>{t.name} ({t.code})</option>
                            ))}
                          </select>
                        </div>
                        <div className="flex min-w-0 flex-col gap-1.5 max-sm:order-3 max-sm:col-span-2">
                          <label htmlFor={`cert_date_${row.key}`} className={LABEL}>Date achieved</label>
                          <input
                            id={`cert_date_${row.key}`} name="cert_achieved_on" type="date" required max={lastAwardDate(type, today)} min={type?.offered_from}
                            value={row.date} onChange={e => update({ date: e.target.value })}
                            className={`${CONTROL} h-[42px] px-3`}
                          />
                        </div>
                        <button
                          type="button" aria-label={`Remove certification ${i + 1}`}
                          onClick={() => setCertRows(rows => rows.filter(r => r.key !== row.key))}
                          className="grid h-[42px] w-9 place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
                        >
                          <Icon className="h-4 w-4">{SI.x}</Icon>
                        </button>
                      </div>
                      {type && (type.validity_value == null || expiry) && (
                        <p className="m-0 flex items-center gap-1.5 text-[12.5px] font-medium text-hmm-ok">
                          <Icon className="h-3.5 w-3.5">{SI.check}</Icon>
                          {type.validity_value == null ? 'Lifetime certificate (no expiry)' : `Valid until ${formatCertDate(expiry)}`}
                        </p>
                      )}
                    </div>
                  )
                })}
                {/* The certification inputs repeat per row, so their messages show once here. */}
                <FieldError name="cert_type_id" className="mt-0! text-hmm-err!" />
                <FieldError name="cert_achieved_on" className="mt-0! text-hmm-err!" />
                <button
                  type="button"
                  onClick={() => setCertRows(rows => [...rows, { key: Date.now(), typeId: '', date: '' }])}
                  disabled={certRows.length >= certTypes.length}
                  className={`${BTN_SECONDARY} h-9! self-start border-dashed`}
                >
                  <Icon className="h-4 w-4">{SI.plus}</Icon>
                  Add certification
                </button>
              </>
            )}
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className={LABEL}>System Gatekeeper ID</span>
              <div className="flex h-[42px] items-center gap-2.5 rounded-xl border border-hmm-line bg-hmm-inset px-3 text-[13.5px]">
                <Icon className="h-4 w-4 flex-none text-hmm-muted">{ID}</Icon>
                <span className="font-mono text-hmm-ink-2">GK-••••</span>
                <span className="ml-auto text-[12px] text-hmm-muted">Auto-generated</span>
              </div>
            </div>
          </SheetSection>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-hmm-navy-soft px-3.5 py-3">
            <input type="checkbox" name="send_welcome_email" defaultChecked className="mt-0.5 h-4 w-4 flex-none accent-hmm-amber" />
            <span className="flex flex-col gap-0.5">
              <b className="text-[13px] font-semibold text-hmm-ink">Send a welcome email now</b>
              <small className="text-[12.5px] leading-[1.45] text-hmm-ink-2">
                It has a link for them to set their own password. Untick to send it later from the gatekeeper&apos;s page (“Resend welcome email”).
              </small>
            </span>
          </label>
        </div>

        <SheetFooter hint="* Required">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
          <button type="submit" disabled={isPending || clubs.length === 0} className={BTN_PRIMARY}>
            {!isPending && <Icon className="h-4 w-4">{SI.plus}</Icon>}
            {isPending ? 'Registering…' : 'Register Gatekeeper'}
          </button>
        </SheetFooter>
      </FormErrorsProvider>
    </form>
  )
}

/** The chosen club's active champions (a club can have more than one). */
export function LinkedChampions({ champions, clubId }: { champions: Champion[]; clubId: string }) {
  const linked = champions.filter(c => c.club_id === clubId)
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className={LABEL}>Linked Club Lead Champion</span>
      <div className="flex min-h-[42px] items-center gap-2.5 rounded-xl border border-hmm-line bg-hmm-inset px-3 py-2 text-[13.5px]">
        <Icon className="h-4 w-4 flex-none text-hmm-muted">{SI.badge}</Icon>
        {linked.length > 0
          ? <span className="min-w-0 break-words font-semibold text-hmm-ink">{linked.map(c => c.full_name).join(', ')}</span>
          : <span className="text-hmm-muted">{clubId ? 'No active champion assigned' : 'Select a club first'}</span>}
      </div>
    </div>
  )
}

/** One column per option (static classes, so Tailwind keeps them). */
const LANGUAGE_COLS = ['grid-cols-1', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3']

/**
 * Preferred Language as radio buttons (same values as before). Only English is
 * offered for now (see gatekeeper-languages.ts, HMM-507); a saved Sinhala or
 * Tamil choice is still shown, selected.
 */
export function LanguageChoice({ defaultValue = 'en' }: { defaultValue?: string | null }) {
  const options = languageOptions(defaultValue)
  const selected = options.some(l => l.value === defaultValue) ? defaultValue : 'en'
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
      <legend className={`${LABEL} mb-1.5 p-0`}>Preferred Language</legend>
      <div className={`grid ${LANGUAGE_COLS[options.length] ?? 'grid-cols-3'} gap-1 rounded-xl border border-hmm-line-strong bg-hmm-surface p-1 max-sm:grid-cols-1`}>
        {options.map(l => (
          <label key={l.value} className="relative">
            <input type="radio" name="preferred_language" value={l.value} defaultChecked={l.value === selected} className="peer sr-only" />
            <span className="flex h-[34px] cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-2 text-[13px] font-medium text-hmm-ink-2 transition-colors hover:bg-hmm-subtle peer-checked:bg-hmm-amber-tint peer-checked:font-semibold peer-checked:text-hmm-amber-ink peer-focus-visible:outline-2 peer-focus-visible:outline-hmm-focus">
              {l.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** "Single Gatekeeper" / "Bulk CSV Upload" choice, as two radio cards (same as Create club). */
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
    <div role="radiogroup" aria-label="How do you want to add gatekeepers?" onKeyDown={onKeyDown} className="grid grid-cols-2 gap-2.5 px-6 pb-3 pt-5 max-sm:grid-cols-1 max-sm:px-4">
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
