'use client'

// The Champion's Add New Gatekeeper panel (/champion/gatekeepers/new):
// one person, or a CSV file (the "Bulk CSV Upload" tab). Redesign step 4b
// (Dec 2026) changed only the look, and moved this file here from the Super
// Admin folder (only the Champion portal used it; Super Admins have
// super-admin/gatekeepers/add-gatekeeper-sheet.tsx). Its unreachable Super
// Admin club picker was left out in the move. Same fields, checks and server
// actions as before. No club_id field is ever sent: the server always puts
// the Gatekeeper in the Champion's own club (resolveScopedClubId in
// actions/gatekeepers.ts).
//
// One addition (agreed for step 4b): when the welcome email was sent, the
// panel closes with a short "Gatekeeper registered…" message, read out
// politely. "Send later" and certificate warnings still stay open, as before.

import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { useRouter } from 'next/navigation'
import { todayDateString } from '@/lib/org-date'
import { formatCertDate, lastAwardDate } from '@/lib/certification-types'
import { expiryFor } from '@/lib/certificates'
import type { AwardableType } from '@/lib/certifications.server'
import { createGatekeeperAction } from '@/actions/gatekeepers'
import { BULK_UPLOAD_MAX_ROWS } from '@/lib/csv'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { SEND_LATER_DONE } from '@/lib/account-sign-in'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { fill, GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import { GatekeeperCsvUpload } from '@/components/champion-gatekeepers/gatekeeper-csv-upload'
import {
  BODY, CHEVRON, FIELD_ERROR, FOCUS, HELP, I, INPUT, LABEL, SELECT, SECONDARY_BTN, PRIMARY_BTN,
  Field, Icon, LanguagePick, Note, Panel, PanelFoot, PanelHead, ReadOnly, Section, Tick,
} from '@/components/champion-gatekeepers/panel-ui'

const T = GATEKEEPER_FORMS_TEXT.add
const F = GATEKEEPER_FORMS_TEXT

type CertDraft = { key: number; typeId: string; date: string }
type Mode = 'single' | 'bulk'

export function CreateGatekeeperForm({
  clubName,
  redirectPath,
  onClose,
  certTypes,
  canAdd,
  canImport,
}: {
  clubName: string
  redirectPath: string
  onClose?: () => void
  // Types the user may add (null: no permission to add certifications).
  certTypes: AwardableType[] | null
  // Which of the two ways the Champion may use (HMM-551); the pages open this
  // form only with at least one. With just one, there are no tabs to choose from.
  canAdd: boolean
  canImport: boolean
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(redirectPath))
  const showSaved = useSavedMessage()
  const [mode, setMode] = useState<Mode>(canAdd ? 'single' : 'bulk')
  const showModes = canAdd && canImport

  const [singleState, singleAction, singlePending] = useActionState(createGatekeeperAction, null)
  const fe = useFormErrors(singleState)
  const { bindForm, onSubmit: checkThen } = fe
  const submitSingle = useSubmitWithoutReset(singleAction)

  const [email, setEmail] = useState('')
  const [certRows, setCertRows] = useState<CertDraft[]>([])
  const today = todayDateString()

  useEffect(() => {
    // "Send later" (no welcome email yet) and certificate warnings stay open
    // so the creator can read what to do next.
    if (singleState?.success && !singleState.inviteDeferred && !singleState.warning) {
      showSaved(T.registered)
      close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [singleState])

  // Bulk has no auto-close at all — the per-row results are the useful output to review, not
  // something to dismiss immediately on success.

  return (
    <Panel>
      <PanelHead
        badge={<Icon className="h-[22px] w-[22px]">{I.people}</Icon>}
        title={T.title}
        sub={fill(T.sub, { club: clubName })}
        onClose={close}
      />

      <div className="flex min-h-0 flex-1 flex-col">
        {showModes && <ModeCards value={mode} onChange={setMode} />}

        <div
          id="add-gatekeeper-panel"
          role={showModes ? 'tabpanel' : undefined}
          aria-labelledby={showModes ? `add-gatekeeper-tab-${mode}` : undefined}
          className="flex min-h-0 flex-1 flex-col"
        >
          {mode === 'single' && singleState?.success && (singleState.inviteDeferred || singleState.warning) ? (
            <>
              <div className={BODY}>
                {singleState.warning && <Note tone="warn" role="alert">{singleState.warning}</Note>}
                {singleState.inviteDeferred && <Note tone="ok" role="status">{SEND_LATER_DONE}</Note>}
              </div>
              <PanelFoot>
                <button type="button" onClick={close} className={PRIMARY_BTN}>{F.done}</button>
              </PanelFoot>
            </>
          ) : mode === 'single' ? (
            <form ref={bindForm} noValidate onSubmit={checkThen(submitSingle)} className="flex min-h-0 flex-1 flex-col">
              <FormErrorsProvider value={fe}>
                <div className={BODY}>
                  {formLevelError(singleState) && <Note tone="err" role="alert">{formLevelError(singleState)}</Note>}

                  <Section id="add-gk-personal" title={T.personal}>
                    <Field id="full_name" label={T.fullName} required icon={I.user} after={<FieldError name="full_name" className={FIELD_ERROR} />}>
                      <input id="full_name" name="full_name" type="text" required autoComplete="off" placeholder={T.namePlaceholder} className={INPUT} />
                    </Field>
                    <Field id="email" label={T.email} required icon={I.mail} after={<FieldError name="email" className={FIELD_ERROR} />}>
                      <input
                        id="email" name="email" type="email" required autoComplete="off" placeholder={T.emailPlaceholder}
                        value={email} onChange={e => setEmail(e.target.value)} className={INPUT}
                      />
                    </Field>
                    <Field id="phone" label={T.phone} required icon={I.phone} after={<FieldError name="phone" className={FIELD_ERROR} />}>
                      <input id="phone" name="phone" type="tel" required autoComplete="off" placeholder={T.phonePlaceholder} className={INPUT} />
                    </Field>
                    <LanguagePick legend={T.language} value="en" />
                  </Section>

                  <Section id="add-gk-club" title={T.clubAssignment}>
                    <ReadOnly icon={I.club} value={clubName} tag={T.yourClub} />
                    <FieldError name="club_id" className={FIELD_ERROR} />
                  </Section>

                  <Section id="add-gk-certs" title={T.certifications}>
                    <p className={HELP}>
                      {T.gatekeeperId} <span className="font-mono font-bold text-hmm-link">GK-••••</span> {T.autoId}
                    </p>
                    {certTypes === null ? (
                      <Note>{T.noCertPermission}</Note>
                    ) : certTypes.length === 0 ? (
                      <Note>{T.noTypes}</Note>
                    ) : (
                      <>
                        {certRows.map((row, i) => {
                          const type = certTypes.find(t => t.id === row.typeId)
                          const expiry = type && row.date ? expiryFor(row.date, type.validity_value, type.validity_unit) : null
                          const update = (patch: Partial<CertDraft>) => setCertRows(rows => rows.map(r => (r.key === row.key ? { ...r, ...patch } : r)))
                          return (
                            <div key={row.key} className="rounded-xl border border-hmm-glass-line bg-hmm-surface p-3.5">
                              <div className="grid grid-cols-[minmax(0,1fr)_150px_32px] items-end gap-3 max-[641px]:grid-cols-[minmax(0,1fr)_32px]">
                                <div className="flex min-w-0 flex-col gap-1.5">
                                  <label htmlFor={`cert_type_${row.key}`} className={LABEL}>{fill(T.certN, { n: i + 1 })}</label>
                                  <select
                                    id={`cert_type_${row.key}`} name="cert_type_id" value={row.typeId} required
                                    onChange={e => update({ typeId: e.target.value })}
                                    style={{ backgroundImage: CHEVRON }} className={SELECT}
                                  >
                                    <option value="">{T.chooseType}</option>
                                    {certTypes.map(t => (
                                      <option key={t.id} value={t.id} disabled={certRows.some(r => r.key !== row.key && r.typeId === t.id)}>
                                        {t.name} ({t.code})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="flex min-w-0 flex-col gap-1.5 max-[641px]:col-start-1 max-[641px]:row-start-2">
                                  <label htmlFor={`cert_date_${row.key}`} className={LABEL}>{T.dateAchieved}</label>
                                  <input
                                    id={`cert_date_${row.key}`} name="cert_achieved_on" type="date" required max={lastAwardDate(type, today)} min={type?.offered_from}
                                    value={row.date} onChange={e => update({ date: e.target.value })}
                                    className={INPUT}
                                  />
                                </div>
                                <button
                                  type="button" aria-label={fill(T.removeCert, { n: i + 1 })}
                                  onClick={() => setCertRows(rows => rows.filter(r => r.key !== row.key))}
                                  className={`grid h-10 w-8 place-items-center rounded-lg text-hmm-muted transition-colors hover:bg-hmm-subtle hover:text-hmm-err max-[641px]:row-start-1 max-[641px]:col-start-2 ${FOCUS}`}
                                >
                                  <Icon>{I.trash}</Icon>
                                </button>
                              </div>
                              {type && (type.validity_value == null || expiry) && (
                                <p className="m-0 mt-2.5 flex items-center gap-2 rounded-xl bg-hmm-ok-soft px-3 py-2 text-[12.5px] font-semibold text-hmm-ok">
                                  <Icon className="h-4 w-4">{I.shield}</Icon>
                                  {type.validity_value == null ? T.lifetime : fill(T.validUntil, { date: formatCertDate(expiry) })}
                                </p>
                              )}
                            </div>
                          )
                        })}
                        {/* The certification inputs repeat per row, so their messages show once here. */}
                        <FieldError name="cert_type_id" className={FIELD_ERROR} />
                        <FieldError name="cert_achieved_on" className={FIELD_ERROR} />
                        <button
                          type="button"
                          onClick={() => setCertRows(rows => [...rows, { key: Date.now(), typeId: '', date: '' }])}
                          disabled={certRows.length >= certTypes.length}
                          className={`${SECONDARY_BTN} h-8! justify-self-start px-3! text-[12.5px]!`}
                        >
                          {T.addCert}
                        </button>
                        <p className={HELP}>{T.certOptional}</p>
                      </>
                    )}
                  </Section>

                  <Tick name="send_welcome_email" label={T.welcome} help={T.welcomeHelp} />
                </div>
                <PanelFoot required>
                  <button type="button" onClick={close} className={SECONDARY_BTN}>{F.cancel}</button>
                  <button type="submit" disabled={singlePending} className={PRIMARY_BTN}>
                    {!singlePending && <Icon>{I.plus}</Icon>}
                    {singlePending ? T.registering : T.register}
                  </button>
                </PanelFoot>
              </FormErrorsProvider>
            </form>
          ) : (
            <GatekeeperCsvUpload clubName={clubName} onClose={close} />
          )}
        </div>
      </div>
    </Panel>
  )
}

// "Single Gatekeeper" / "Bulk CSV Upload" as the design's two cards. A tab
// list as before: Tab reaches the chosen card; the left and right arrow keys
// (and Home / End) move between them.
const MODES: Mode[] = ['single', 'bulk']
function ModeCards({ value, onChange }: { value: Mode; onChange: (m: Mode) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const move = (index: number) => {
    const next = (index + MODES.length) % MODES.length
    onChange(MODES[next])
    refs.current[next]?.focus()
  }
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); move(i + 1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); move(i - 1) }
    else if (e.key === 'Home') { e.preventDefault(); move(0) }
    else if (e.key === 'End') { e.preventDefault(); move(MODES.length - 1) }
  }
  return (
    <div role="tablist" aria-label={T.tabs} className="grid flex-none grid-cols-2 gap-2.5 px-6 pt-5 max-[641px]:px-4">
      {MODES.map((m, i) => {
        const on = m === value
        return (
          <button
            key={m}
            ref={el => { refs.current[i] = el }}
            type="button"
            role="tab"
            id={`add-gatekeeper-tab-${m}`}
            aria-selected={on}
            aria-controls="add-gatekeeper-panel"
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(m)}
            onKeyDown={e => onKeyDown(e, i)}
            className={`flex min-h-[64px] min-w-0 items-center gap-2.5 rounded-hmm-md border p-3 text-left transition-[border-color,box-shadow] ${FOCUS} focus-visible:outline-offset-2 ${
              on ? 'border-hmm-amber bg-hmm-surface shadow-[0_0_0_3px_var(--hmm-amber-tint)]' : 'border-hmm-glass-line bg-hmm-hover hover:border-hmm-ink-2'
            }`}
          >
            <span aria-hidden="true" className={`grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] ${on ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-ink-2'}`}>
              <Icon className="h-[19px] w-[19px]">{m === 'single' ? I.user : I.file}</Icon>
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-[13.5px] font-bold text-hmm-ink max-[400px]:text-[12.5px]">{m === 'single' ? T.single : T.bulk}</b>
              <small className="text-[12px] text-hmm-muted">{m === 'single' ? T.singleHint : fill(T.bulkLimit, { n: BULK_UPLOAD_MAX_ROWS })}</small>
            </span>
          </button>
        )
      })}
    </div>
  )
}
