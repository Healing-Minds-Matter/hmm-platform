'use client'

// "Add certification to several" on the Champion's Gatekeepers page (Story
// 10.5 Sc07): one type and date for everyone who attended a training session.
// Redesign step 4b (Dec 2026) moved it from a pop-up to the design's side
// panel; the type is chosen from cards and the format from a switch (same
// fields and values as the old lists). The state and the server action are
// the shared useBulkAward, unchanged; so are the limits and the results.

import { useState, type ReactNode } from 'react'
import { useBulkAward, type BulkPerson } from '@/components/certifications/bulk-award-button'
import { CertChips } from '@/components/certifications/cert-chips'
import type { CurrentCert } from '@/lib/cert-summary'
import { formatCertDate, lastAwardDate, validityLabel } from '@/lib/certification-types'
import { FORMAT_LABEL, type CertificateFormat } from '@/lib/certificates'
import type { AwardableType } from '@/lib/certifications.server'
import { initials } from '@/lib/champion/gatekeepers'
import { fill, GATEKEEPER_FORMS_TEXT } from '@/lib/champion/text'
import { Counts } from './gatekeeper-csv-upload'
import {
  BODY, HELP, I, INPUT, LABEL, LINK_BTN, PRIMARY_BTN, SECONDARY_BTN,
  ChampionSheet, Field, Icon, Note, Panel, PanelFoot, PanelHead, Required,
} from './panel-ui'

const T = GATEKEEPER_FORMS_TEXT.several
const F = GATEKEEPER_FORMS_TEXT
const FORM_ID = 'add-to-several-form'

type Props = {
  people: BulkPerson[]
  types: AwardableType[]
  today: string
  /** Each person's current certificates, and the types they are of. */
  certs: Map<string, CurrentCert[]>
  certTypes: { id: string; name: string; code: string; status: string }[]
}

/** The list page's button and its side panel. */
export function AddToSeveralButton({ className, label, ...props }: Props & { className: string; label: ReactNode }) {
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
        <ChampionSheet onClose={close}>
          <AddToSeveral key={round} {...props} onClose={close} />
        </ChampionSheet>
      )}
    </>
  )
}

function AddToSeveral({ people, types, today, certs, certTypes, onClose }: Props & { onClose: () => void }) {
  const {
    state, pending, onSubmit, typeId, setTypeId, date, setDate, format, setFormat,
    search, setSearch, picked, type, expiry, shown, toggle, allShownPicked, setShown,
  } = useBulkAward({ people, types, initialClub: '' })

  const typeMap = new Map(certTypes.map(t => [t.id, t]))

  if (state?.done) {
    const ok = state.done.filter(d => d.ok).length
    return (
      <Panel>
        <PanelHead
          badge={<Icon className="h-[22px] w-[22px]">{I.shield}</Icon>}
          title={T.doneTitle}
          sub={type ? fill(T.doneSubType, { ok, n: state.done.length, type: type.name, date: formatCertDate(date) }) : fill(T.doneSub, { ok, n: state.done.length })}
          onClose={onClose}
        />
        <div className={BODY}>
          <Counts a={ok} b={state.done.length - ok} labelA={T.added} labelB={T.notAdded} />
          <ul className="m-0 list-none overflow-hidden rounded-[14px] border border-hmm-line p-0">
            {state.done.map((d, i) => (
              <li key={i} className={`flex items-center gap-3 border-t border-hmm-line px-3.5 py-2.5 text-[13px] first:border-t-0 ${d.ok ? '' : 'bg-hmm-err-soft/40'}`}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold text-hmm-ink [overflow-wrap:anywhere]">{d.name}</span>
                  <span className={`text-[12.5px] ${d.ok ? 'text-hmm-ok' : 'text-hmm-err'}`}>{d.ok ? (d.note ?? T.added) : d.note}</span>
                </span>
                <Icon className={`h-4 w-4 ${d.ok ? 'text-hmm-ok' : 'text-hmm-err'}`}>{d.ok ? I.check : I.warn}</Icon>
              </li>
            ))}
          </ul>
        </div>
        <PanelFoot>
          <button type="button" onClick={onClose} className={PRIMARY_BTN}>{F.done}</button>
        </PanelFoot>
      </Panel>
    )
  }

  return (
    <Panel>
      <PanelHead badge={<Icon className="h-[22px] w-[22px]">{I.shield}</Icon>} title={T.title} sub={T.sub} onClose={onClose} />
      <form id={FORM_ID} onSubmit={onSubmit} className={BODY}>
        {state?.error && <Note tone="err" role="alert">{state.error}</Note>}

        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="m-0 mb-2 p-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">{T.type}<Required /></legend>
          <div className="grid grid-cols-2 gap-2 max-[761px]:grid-cols-1">
            {types.map(t => (
              <label
                key={t.id}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-solid focus-within:outline-hmm-focus ${
                  typeId === t.id ? 'border-hmm-amber bg-hmm-amber-tint' : 'border-hmm-line-strong'
                }`}
              >
                <input type="radio" name="type_id" value={t.id} checked={typeId === t.id} onChange={() => setTypeId(t.id)} required className="mt-[3px] flex-none accent-hmm-navy [.hmm-dark_&]:accent-hmm-amber" />
                <span className="flex min-w-0 flex-col">
                  <b className="text-[13px] font-semibold text-hmm-ink">{t.name}</b>
                  <small className="text-[11.5px] text-hmm-muted">{fill(T.typeCard, { code: t.code, validity: validityLabel(t) })}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid min-w-0 gap-3.5 rounded-hmm-lg border border-hmm-glass-line bg-hmm-hover p-4">
          <Field id="bulk-date" label={T.date} required icon={I.shield}>
            <input
              id="bulk-date" type="date" name="achieved_on" value={date} required
              max={lastAwardDate(type, today)} min={type?.offered_from}
              onChange={e => setDate(e.target.value)} className={INPUT}
            />
          </Field>
          <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
            <legend className={`${LABEL} mb-1.5 p-0`}>{T.format}</legend>
            <div className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-hmm-subtle p-[3px]">
              {(Object.keys(FORMAT_LABEL) as CertificateFormat[]).map(f => (
                <label key={f} className="relative">
                  <input type="radio" name="format" value={f} checked={format === f} onChange={() => setFormat(f)} className="peer absolute opacity-0" />
                  <span className="block cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-[7px] text-center text-[13px] font-medium text-hmm-ink-2 transition-colors peer-checked:bg-hmm-glass-strong peer-checked:font-semibold peer-checked:text-hmm-ink peer-checked:shadow-[var(--hmm-shadow)] peer-focus-visible:outline-2 peer-focus-visible:outline-solid peer-focus-visible:outline-hmm-focus">
                    {FORMAT_LABEL[f]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {type && (type.validity_value == null || expiry) && (
            <p className="m-0 flex items-center gap-2.5 rounded-xl bg-hmm-ok-soft px-3.5 py-2.5 text-[13px] font-semibold text-hmm-ok">
              <Icon>{I.shield}</Icon>
              {type.validity_value == null ? T.lifetime : fill(T.validUntil, { date: formatCertDate(expiry) })}
            </p>
          )}
        </div>

        <section className="flex min-w-0 flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="m-0 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase leading-normal tracking-[0.08em]! text-hmm-muted">
              {T.who}<Required />
            </h3>
            <span aria-live="polite" className="text-[12.5px] font-medium text-hmm-ink-2">{fill(T.selected, { n: picked.size })}</span>
          </div>
          <div className="relative flex items-center">
            <Icon className="pointer-events-none absolute left-3 h-4 w-4 text-hmm-muted">{I.search}</Icon>
            <input type="search" aria-label={T.search} placeholder={T.searchPlaceholder} value={search} onChange={e => setSearch(e.target.value)} className={`${INPUT} pl-[38px]`} />
          </div>
          <div className="flex flex-wrap gap-4">
            <button type="button" onClick={() => setShown(true)} disabled={!shown.length || allShownPicked} className={`${LINK_BTN} min-h-6`}>{T.selectShown}</button>
            <button type="button" onClick={() => setShown(false)} disabled={!shown.some(p => picked.has(p.id))} className={`${LINK_BTN} min-h-6`}>{T.clearShown}</button>
          </div>
          <div className="max-h-[280px] overflow-y-auto rounded-xl border border-hmm-line p-1">
            {shown.length === 0 ? (
              <p className="m-0 px-4 py-5 text-center text-[13px] text-hmm-muted">{people.length ? T.nobodyFound : T.nobody}</p>
            ) : shown.map(p => (
              <label key={p.id} className="flex cursor-pointer flex-wrap items-center gap-2.5 rounded-[10px] px-2.5 py-2 hover:bg-hmm-subtle">
                <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 flex-none accent-hmm-navy [.hmm-dark_&]:accent-hmm-amber" />
                <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-full bg-hmm-navy-soft text-[11px] font-bold text-hmm-ink-2">{initials(p.name)}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-[13.5px] font-semibold text-hmm-ink">{p.name}</b>
                  {p.code && <small className="truncate font-mono text-[12px] text-hmm-muted">{p.code}</small>}
                </span>
                <span className="flex-none max-[641px]:basis-full max-[641px]:pl-[68px]">
                  <CertChips certs={certs.get(p.id) ?? []} types={typeMap} today={today} theme="hmm" />
                </span>
              </label>
            ))}
          </div>
          {/* Ticked people from other searches stay selected. */}
          {[...picked].map(id => <input key={id} type="hidden" name="holder_ids" value={id} />)}
          <p className={HELP}>{T.renewNote}</p>
        </section>
      </form>
      <PanelFoot required>
        <button type="button" onClick={onClose} className={SECONDARY_BTN}>{F.cancel}</button>
        <button type="submit" form={FORM_ID} disabled={pending || picked.size === 0} className={PRIMARY_BTN}>
          {!pending && <Icon>{I.shield}</Icon>}
          {pending ? T.adding : picked.size ? fill(T.addTo, { n: picked.size, people: picked.size === 1 ? T.person : T.people }) : T.addToNobody}
        </button>
      </PanelFoot>
    </Panel>
  )
}
