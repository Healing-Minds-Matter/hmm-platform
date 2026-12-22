'use client'

// Certifications → Reviews for Super Admins (portal redesign, Dec 2026):
// the Waiting / Verified / Dismissed / All filter, the review table, a
// "Verify" question and the "Dismiss" side sheet. Same server actions and
// rules as before (verifySelfReportedAction, removeSelfReportedAction,
// attachmentLinkAction). The Champion portal keeps the shared ReviewQueue.

import { useActionState, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import { ScrollTable } from '@/components/scroll-table'
import { Badge } from '@/components/certifications/cert-ui'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { formatCertDate } from '@/lib/certification-types'
import { SELF_REMOVE_REASONS, type ReviewFilter } from '@/lib/self-reported'
import { attachmentLinkAction, type CertActionState } from '@/actions/certificates'
import { removeSelfReportedAction, verifySelfReportedAction } from '@/actions/self-reported'
import { BTN, BTN_PRIMARY, BTN_SECONDARY, CONTROL, Icon, LABEL, Required, SI, Sheet, SheetFooter, SheetHeader, SheetSection } from '../../clubs/club-sheet'
import type { ReviewRow } from './load-reviews'
import { decidedOn } from './decided-on'

const BASE = '/super-admin/certifications/reviews'
const FILTERS: { key: ReviewFilter; label: string }[] = [
  { key: 'waiting', label: 'Waiting' },
  { key: 'verified', label: 'Verified' },
  { key: 'removed', label: 'Dismissed' },
  { key: 'all', label: 'All' },
]
const CLIP = <path d="m21 11-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l8-8" />
const INBOX = <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" /></>

// Phones/tablets: the table scrolls sideways inside the card with the person
// column pinned (ScrollTable), on the theme's own solid background.
const PINNED_THEME = [
  'relative',
  // HMM-505: scrolls inside its card on laptops too, not the whole page.
  'overflow-x-auto',
  'max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!',
].join(' ')
const th = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const td = 'border-b border-hmm-line px-[18px] py-3 align-middle'
const SMALL = 'h-8 rounded-lg px-3 text-[12.5px]'
const BTN_DANGER = `${BTN} bg-hmm-err text-white hover:opacity-90 [.hmm-dark_&]:text-[#0A1322]`

const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

type Popup = { kind: 'verify' | 'dismiss'; row: ReviewRow }

export function ReviewsTable({ filter, rows, tally, perms, today }: {
  filter: ReviewFilter
  rows: ReviewRow[]
  tally: Record<ReviewFilter, number>
  perms: { verify: boolean; reviewRemove: boolean }
  today: string
}) {
  const [popup, setPopup] = useState<Popup | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const close = () => setPopup(null)
  const done = (message: string) => { setPopup(null); setNotice(message) }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-5 pb-3.5 pt-3 max-sm:px-4">
        <nav aria-label="Review filter" className="inline-flex flex-wrap gap-1 rounded-[11px] border border-hmm-line bg-hmm-subtle p-1">
          {FILTERS.map(f => {
            const on = f.key === filter
            return (
              <Link
                key={f.key}
                href={f.key === 'waiting' ? BASE : `${BASE}?show=${f.key}`}
                aria-current={on ? 'page' : undefined}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${
                  on ? 'bg-hmm-surface font-semibold text-hmm-ink shadow-[0_1px_2px_rgba(2,12,27,.12)]' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
                }`}
              >
                {f.label} <span className="tabular-nums text-hmm-muted">{tally[f.key]}</span>
              </Link>
            )
          })}
        </nav>
        <p className="m-0 flex min-w-0 flex-[1_1_280px] items-center gap-2 text-[12.5px] text-hmm-muted">
          <Icon className="h-[15px] w-[15px] flex-none">{SI.info}</Icon>
          <span>Review certifications people have added themselves. Verified ones still don’t count as official certificates.</span>
        </p>
      </div>

      {notice && (
        <div role="status" className="mx-5 mb-3 flex items-center justify-between gap-3 rounded-xl bg-hmm-ok-soft px-4 py-2.5 text-[13px] font-medium text-hmm-ok max-sm:mx-4">
          <span className="flex items-center gap-2"><Icon>{SI.check}</Icon>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Close message" className="grid h-7 w-7 place-items-center rounded-lg hover:bg-hmm-subtle">
            <Icon className="h-3.5 w-3.5">{SI.x}</Icon>
          </button>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 border-t border-hmm-line px-3 py-10 text-center text-hmm-muted">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{INBOX}</Icon></div>
          <b className="text-[14px] text-hmm-ink">{filter === 'waiting' ? 'Nothing is waiting for review.' : 'Nothing to show.'}</b>
        </div>
      ) : (
        <ScrollTable label="Self-reported certifications" minWidth={900} className={`${PINNED_THEME} border-t border-hmm-line`}>
          <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
            <thead>
              <tr>
                <th scope="col" className={th}>Person</th>
                <th scope="col" className={th}>Certification</th>
                <th scope="col" className={th}>Achieved · Expires</th>
                <th scope="col" className={th}>Attachment</th>
                <th scope="col" className={`${th} text-right`}>Review</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className="transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0">
                  <th scope="row" className={`${td} text-left font-normal`}>
                    <span className="flex min-w-[200px] max-w-[280px] items-center gap-3">
                      <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-full bg-hmm-navy-soft text-[12.5px] font-bold text-hmm-navy">
                        {r.person ? initials(r.person.name) : '?'}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        {r.person
                          ? <Link href={r.person.href} className="truncate rounded font-semibold text-hmm-ink hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">{r.person.name}</Link>
                          : <b className="font-semibold">Unknown person</b>}
                        {r.person && <small className="truncate text-[12px] text-hmm-muted">{r.person.role}{r.person.club ? ` · ${r.person.club}` : ''}</small>}
                      </span>
                    </span>
                  </th>
                  <td className={td}>
                    <span className="flex min-w-[160px] max-w-[260px] flex-col">
                      <b className="font-semibold [overflow-wrap:anywhere]">{r.name}</b>
                      <small className="text-[12px] text-hmm-muted">{r.organisation}</small>
                    </span>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    <span className="flex flex-col">
                      <span>{formatCertDate(r.achieved_on)}</span>
                      <small className={`text-[12px] ${r.expires_on && r.expires_on < today ? 'text-hmm-err' : 'text-hmm-muted'}`}>
                        {r.expires_on ? `${r.expires_on < today ? 'Expired ' : ''}${formatCertDate(r.expires_on)}` : 'No expiry'}
                      </small>
                    </span>
                  </td>
                  <td className={td}>
                    {r.attachment_path ? <AttachmentLink id={r.id} path={r.attachment_path} /> : <span className="text-hmm-muted">None</span>}
                  </td>
                  <td className={`${td} text-right`}>
                    <ReviewCell row={r} perms={perms} onVerify={() => setPopup({ kind: 'verify', row: r })} onDismiss={() => setPopup({ kind: 'dismiss', row: r })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      )}

      {/* Rendered into <body>: the card around this table moves on hover
          (.hmm-card:hover transform), which would trap a fixed overlay inside it. */}
      {popup && createPortal(
        popup.kind === 'verify'
          ? <ModalOverlay onClose={close} maxWidth={440}><VerifyConfirm row={popup.row} onClose={close} onDone={done} /></ModalOverlay>
          : <ModalOverlay onClose={close} variant="sheet" maxWidth={560}><DismissSheet row={popup.row} onClose={close} onDone={done} /></ModalOverlay>,
        document.body,
      )}
    </>
  )
}

function ReviewCell({ row: r, perms, onVerify, onDismiss }: {
  row: ReviewRow; perms: { verify: boolean; reviewRemove: boolean }; onVerify: () => void; onDismiss: () => void
}) {
  const dismissBtn = perms.reviewRemove && (
    <button type="button" onClick={onDismiss} className={`${BTN_SECONDARY} ${SMALL}`}>Dismiss</button>
  )
  if (r.state === 'unverified') {
    return (
      <span className="inline-flex items-center justify-end gap-2">
        {dismissBtn}
        {perms.verify && (
          <button type="button" onClick={onVerify} className={`${BTN_PRIMARY} ${SMALL}`}>
            <Icon className="h-3.5 w-3.5">{SI.check}</Icon>Verify
          </button>
        )}
      </span>
    )
  }
  if (r.state === 'verified') {
    return (
      <span className="inline-flex flex-col items-end gap-1">
        <span className="inline-flex items-center gap-2">
          <Badge tone="ok" theme="hmm">Verified</Badge>
          {/* A verified one can still be dismissed later (same rule as before). */}
          {perms.reviewRemove && (
            <button type="button" onClick={onDismiss} className="rounded text-[12px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">Dismiss</button>
          )}
        </span>
        <small className="text-[12px] text-hmm-muted">Verified by {r.reviewer ?? 'a reviewer'}{decidedOn(r.reviewed_at)}</small>
      </span>
    )
  }
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Badge tone="grey" theme="hmm">Dismissed</Badge>
      <small className="text-[12px] text-hmm-muted">Dismissed by {r.reviewer ?? 'a reviewer'}{decidedOn(r.reviewed_at)}</small>
      {(r.removed_reason_category || r.removed_reason) && (
        <small className="max-w-[260px] text-right text-[12px] text-hmm-muted break-words">
          {[r.removed_reason_category, r.removed_reason].filter(Boolean).join(': ')}
        </small>
      )}
    </span>
  )
}

function AttachmentLink({ id, path }: { id: string; path: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const ext = path.split('.').pop()?.toUpperCase() ?? ''
  return (
    <button
      type="button"
      onClick={async () => {
        if (state === 'busy') return
        setState('busy')
        const url = await attachmentLinkAction('self', id)
        setState(url ? 'idle' : 'failed')
        if (url) window.open(url, '_blank', 'noopener')
      }}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded text-[12.5px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
    >
      <Icon className="h-3.5 w-3.5 flex-none">{CLIP}</Icon>
      {{ idle: `Open ${ext}`.trim(), busy: 'Opening…', failed: 'Couldn’t open, retry' }[state]}
    </button>
  )
}

function useClosing(action: (s: CertActionState, f: FormData) => Promise<CertActionState>, onDone: () => void) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(action, null)
  useEffect(() => {
    if (state?.success) { onDone(); router.refresh() }
  }, [state, onDone, router])
  // Submitted without React's automatic reset, so a refused save keeps what was chosen.
  return { state, onSubmit: useSubmitWithoutReset(formAction), pending }
}

function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-hmm-err/30 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-err">
      <Icon className="mt-px h-4 w-4 flex-none">{SI.info}</Icon><span>{children}</span>
    </div>
  )
}

function VerifyConfirm({ row, onClose, onDone }: { row: ReviewRow; onClose: () => void; onDone: (m: string) => void }) {
  const who = row.person?.name ?? 'The holder'
  const { state, onSubmit, pending } = useClosing(verifySelfReportedAction, () => onDone(`Certification verified. ${who} has been told.`))
  return (
    <form onSubmit={onSubmit} className="hmm-chrome hmm-pop flex flex-col gap-4 rounded-[20px] border border-hmm-line bg-hmm-surface p-6 text-hmm-ink shadow-hmm-lg font-[family-name:var(--font-inter)]">
      <input type="hidden" name="self_id" value={row.id} />
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-hmm-ok-soft text-hmm-ok"><Icon className="h-5 w-5">{SI.check}</Icon></span>
        <div className="min-w-0">
          <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[17px] font-bold! tracking-[-0.01em]!">Verify {row.name}?</h2>
          <p className="mt-0.5 text-[12.5px] text-hmm-muted">{row.organisation} · achieved {formatCertDate(row.achieved_on)}</p>
        </div>
      </div>
      {state?.error && <ErrorBox>{state.error}</ErrorBox>}
      <p className="m-0 text-[13.5px] text-hmm-ink-2">
        Confirm you’ve checked the details{row.attachment_path ? ' and the attachment' : ''}. {who} will be told. A verified self-reported certification still doesn’t count as an official certificate.
      </p>
      <div className="flex justify-end gap-2.5">
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        <button type="submit" disabled={pending} className={BTN_PRIMARY}>
          {!pending && <Icon className="h-4 w-4">{SI.check}</Icon>}{pending ? 'Verifying…' : 'Verify'}
        </button>
      </div>
    </form>
  )
}

function DismissSheet({ row, onClose, onDone }: { row: ReviewRow; onClose: () => void; onDone: (m: string) => void }) {
  const who = row.person?.name ?? 'The holder'
  const { state, onSubmit, pending } = useClosing(removeSelfReportedAction, () => onDone(`Certification dismissed. ${who} has been told.`))
  const [category, setCategory] = useState('')
  const [reason, setReason] = useState('')
  return (
    <Sheet>
      <SheetHeader badge={row.person ? initials(row.person.name) : '?'} badgeMuted title="Dismiss this certification?" sub={<>{who} · {row.name}</>} onClose={onClose} />
      <form onSubmit={onSubmit} className="flex flex-1 flex-col overflow-hidden">
        <input type="hidden" name="self_id" value={row.id} />
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
          {state?.error && <ErrorBox>{state.error}</ErrorBox>}
          <div className="flex items-start gap-2.5 rounded-xl border border-hmm-warn/30 bg-hmm-warn-soft px-3.5 py-3 text-[13px] text-hmm-warn">
            <Icon className="mt-px h-4 w-4 flex-none">{SI.warn}</Icon>
            <span>{who} will be told, with your reason, and that they can add it again (for example with a clearer attachment).</span>
          </div>
          <SheetSection id="dismiss-reason" title="Reason">
            <fieldset className="m-0 grid gap-2 border-0 p-0">
              <legend className={`${LABEL} mb-1`}>Reason<Required /></legend>
              {SELF_REMOVE_REASONS.map(r => (
                <label key={r} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[13.5px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-hmm-focus ${
                  category === r ? 'border-hmm-amber bg-hmm-amber-tint text-hmm-ink' : 'border-hmm-line-strong bg-hmm-surface text-hmm-ink-2 hover:bg-hmm-subtle'
                }`}>
                  <input type="radio" name="category" value={r} checked={category === r} onChange={() => setCategory(r)} required className="h-4 w-4 accent-[var(--hmm-amber)]" />
                  {r}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="dismiss-explanation" className={LABEL}>Explanation<Required /></label>
              <textarea
                id="dismiss-explanation" name="reason" rows={4} minLength={10} required value={reason} onChange={e => setReason(e.target.value)}
                aria-describedby="dismiss-explanation-help" className={`${CONTROL} resize-y px-3.5 py-2.5`}
              />
              <small id="dismiss-explanation-help" className="text-[12px] text-hmm-muted">At least 10 characters. The person will see this.</small>
            </div>
          </SheetSection>
        </div>
        <SheetFooter hint="* Required">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
          <button type="submit" disabled={pending} className={BTN_DANGER}>{pending ? 'Dismissing…' : 'Dismiss certification'}</button>
        </SheetFooter>
      </form>
    </Sheet>
  )
}
