'use client'

// Champion Gatekeepers quick view (redesign step 4; design: the prototype's
// quick-view panel). Opens on the right from a row, a name or the eye button,
// with no extra server round trip: the list already has each shown
// Gatekeeper's details. The open Gatekeeper lives in the URL
// (`gatekeeper=<id>`), so Back closes it and the link can be shared (page.tsx
// then reads that Gatekeeper too, from the Champion's own club only).
//
// It only shows information. Its one button opens the full Gatekeeper page;
// there is no Deactivate, Edit or Reactivate here (those stay where they were).
// Same behaviour as Super Admin's quick view (super-admin/gatekeepers/gatekeeper-quick-view.tsx).

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type KeyboardEvent, type MouseEvent, type ReactNode,
} from 'react'
import { certChipText, listStatusOf, LIST_STATUSES, type CurrentCert, type ListStatus } from '@/lib/cert-summary'
import { languageLabel, withGatekeeperQuickView } from '@/lib/gatekeeper-list'
import { CHAMPION_GATEKEEPERS_PATH, CHAMPION_STATUS_TONE, initials, PILL_TONE, type PillTone } from '@/lib/champion/gatekeepers'
import { GATEKEEPERS_TEXT } from '@/lib/champion/text'
import { NO_CERT_VIEW_MESSAGE } from '@/lib/cert-view'
import { PERSON_CERT_STATUS_LABEL, type PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'

const T = GATEKEEPERS_TEXT.qv

/** What the quick view shows about one Gatekeeper (all read with the Champion's own access). */
export type QuickViewGatekeeper = {
  id: string
  full_name: string
  email: string
  phone: string | null
  gatekeeper_code: string | null
  preferred_language: string | null
  is_active: boolean
  deactivation_reason: string | null
  status: PersonCertStatus
  certs: CurrentCert[]
}

type QuickView = { open: (gatekeeperId: string, opener?: HTMLElement | null) => void }
const Ctx = createContext<QuickView | null>(null)

function useQuickView(): QuickView {
  const qv = useContext(Ctx)
  if (!qv) throw new Error('useQuickView must be used inside <GatekeeperQuickViewProvider>')
  return qv
}

const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
const X = <path d="M6 6l12 12M18 6 6 18" />
const EXPAND = <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
const SHIELD = <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>
const CLUB = <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />

const CERT_TONE: Record<ListStatus, PillTone> = { valid: 'ok', expiring_soon: 'warn', expired: 'err' }

export function Pill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold leading-[1.5] ${PILL_TONE[tone]}`}>
      <i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  )
}

export function GatekeeperQuickViewProvider({ gatekeepers, types: typeList, clubName, today, mayViewCerts = true, children }: {
  gatekeepers: QuickViewGatekeeper[]
  types: { id: string; name: string }[]
  clubName: string
  today: string
  /** HMM-634: off without "View certification journeys"; certificates then say so. */
  mayViewCerts?: boolean
  children: ReactNode
}) {
  const types = useMemo(() => new Map(typeList.map(t => [t.id, t])), [typeList])
  const searchParams = useSearchParams()
  const gatekeeperId = searchParams.get('gatekeeper')
  const gatekeeper = gatekeeperId ? gatekeepers.find(g => g.id === gatekeeperId) ?? null : null
  const opener = useRef<HTMLElement | null>(null)
  const pushed = useRef(false)

  const open = useCallback((id: string, from?: HTMLElement | null) => {
    opener.current = from ?? (document.activeElement as HTMLElement | null)
    pushed.current = true
    window.history.pushState(null, '', withGatekeeperQuickView(window.location.pathname + window.location.search, id))
  }, [])

  const close = useCallback(() => {
    // Opened here: step back so Back/Forward stay tidy. Opened from a shared link: drop the param.
    if (pushed.current) {
      pushed.current = false
      window.history.back()
    } else {
      window.history.replaceState(null, '', withGatekeeperQuickView(window.location.pathname + window.location.search, null))
    }
  }, [])

  // When the panel closes (× / Esc / scrim / Back), return focus to what opened it.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (gatekeeper) wasOpen.current = true
    else if (wasOpen.current) {
      wasOpen.current = false
      if (opener.current?.isConnected) opener.current.focus()
      opener.current = null
    }
  }, [gatekeeper])

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      {gatekeeper && <Drawer key={gatekeeper.id} gatekeeper={gatekeeper} types={types} clubName={clubName} today={today} mayViewCerts={mayViewCerts} onClose={close} />}
    </Ctx.Provider>
  )
}

/** A link to the Gatekeeper's page that opens the quick view on a plain click (new-tab clicks still open the page). */
export function GatekeeperQuickViewLink({ gatekeeperId, className, label, title, children }: {
  gatekeeperId: string; className?: string; label?: string; title?: string; children: ReactNode
}) {
  const { open } = useQuickView()
  return (
    <Link
      href={`${CHAMPION_GATEKEEPERS_PATH}/${gatekeeperId}`}
      aria-label={label}
      title={title}
      aria-haspopup="dialog"
      className={className}
      onClick={e => {
        if (!isPlainClick(e)) return
        e.preventDefault()
        open(gatekeeperId, e.currentTarget)
      }}
    >
      {children}
    </Link>
  )
}

/** A table row that opens the quick view when clicked anywhere outside its own links and buttons. */
export function GatekeeperQuickViewRow({ gatekeeperId, className, children }: { gatekeeperId: string | null; className?: string; children: ReactNode }) {
  const qv = useQuickView()
  function onClick(e: MouseEvent<HTMLTableRowElement>) {
    if (!gatekeeperId) return
    if ((e.target as HTMLElement).closest('a, button, form, input, select, textarea')) return
    if (window.getSelection()?.toString()) return   // selecting text, not opening
    qv.open(gatekeeperId, e.currentTarget.querySelector<HTMLElement>('a'))
  }
  return <tr onClick={onClick} className={className}>{children}</tr>
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

function Drawer({ gatekeeper: g, types, clubName, today, mayViewCerts, onClose }: {
  gatekeeper: QuickViewGatekeeper
  types: Map<string, { name: string }>
  clubName: string
  today: string
  mayViewCerts: boolean
  onClose: () => void
}) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    closeBtn.current?.focus()
    const raf = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  // Esc closes the panel wherever focus is.
  useEffect(() => {
    const onEsc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onEsc)
    return () => document.removeEventListener('keydown', onEsc)
  }, [onClose])

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab' || !panel.current) return
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null)
    if (!items.length) return
    const first = items[0], last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const certs = [...g.certs].sort((a, b) => (types.get(a.type_id)?.name ?? '').localeCompare(types.get(b.type_id)?.name ?? ''))
  const box = 'rounded-2xl border border-hmm-glass-line bg-hmm-hover px-4 py-3.5'

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-[60] bg-hmm-scrim transition-opacity duration-200 motion-reduce:transition-none ${shown ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className={`fixed inset-y-0 right-0 z-[61] flex w-[500px] max-w-full flex-col border-l border-hmm-glass-line bg-hmm-glass-strong text-[14px] leading-normal text-hmm-ink shadow-[var(--hmm-shadow-lg)] backdrop-blur-[18px] backdrop-saturate-150 transition-transform duration-200 ease-out motion-reduce:transition-none ${shown ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-[641px]:px-[18px]">
          <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-full text-[15px] font-bold ${g.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-none-soft text-hmm-none'}`}>
            {initials(g.full_name)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-normal tracking-[-0.01em]! text-hmm-ink">{g.full_name}</h2>
            <p className="mb-1.5 mt-0.5 text-[12.5px] text-hmm-muted">
              {g.gatekeeper_code && <><span className="rounded-md border border-hmm-line bg-hmm-subtle px-[7px] py-0.5 align-[1px] font-mono text-[11.5px] font-semibold text-hmm-ink-2">{g.gatekeeper_code}</span>{' '}</>}
              {clubName}
            </p>
            {(mayViewCerts || !g.is_active) && <Pill tone={CHAMPION_STATUS_TONE[g.status]}>{PERSON_CERT_STATUS_LABEL[g.status]}</Pill>}
          </div>
          <button
            ref={closeBtn}
            type="button"
            onClick={onClose}
            aria-label={T.close}
            className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus"
          >
            <Icon className="h-[18px] w-[18px]">{X}</Icon>
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-[641px]:px-[18px]">
          {!g.is_active && (
            <div role="note" className="rounded-xl bg-hmm-err-soft px-3 py-2.5 pl-[22px] text-[12.5px]">
              <b className="font-bold">{T.inactive}</b>
              <p className="my-[12.5px]">{g.deactivation_reason === 'club_deactivated' ? T.clubDeactivated : T.manual}</p>
            </div>
          )}

          <Section title={T.certifications}>
            <div className={box}>
              {!mayViewCerts ? (
                <p role="note" className="m-0 text-hmm-muted">{NO_CERT_VIEW_MESSAGE}</p>
              ) : certs.length ? (
                <ul className="flex flex-col gap-2.5">
                  {certs.map(c => {
                    const tone = CERT_TONE[listStatusOf(c.status)]
                    return (
                      <li key={c.id} className="flex items-center gap-2.5">
                        <span aria-hidden="true" className={`grid h-[30px] w-[30px] flex-none place-items-center rounded-[10px] ${PILL_TONE[tone]}`}><Icon className="h-[15px] w-[15px]">{SHIELD}</Icon></span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <b className="truncate text-[13px] font-semibold">{types.get(c.type_id)?.name ?? '—'}</b>
                          <small className="text-[12px] text-hmm-muted">{certChipText(c, today)}</small>
                        </span>
                        <Pill tone={tone}>{LIST_STATUSES.find(x => x.id === listStatusOf(c.status))?.label}</Pill>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="m-0 text-hmm-muted">{T.none}</p>
              )}
            </div>
          </Section>

          <div className="grid grid-cols-2 gap-3">
            {mayViewCerts && <Tile value={certs.length} label={T.certifications} />}
            <Tile value={languageLabel(g.preferred_language)} label={T.language} />
          </div>

          <Section title={T.contact}>
            <div className={box}>
              <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 py-[13px] text-[13px]">
                <dt className="text-hmm-muted">{T.email}</dt><dd className="m-0 font-medium [overflow-wrap:anywhere]">{g.email}</dd>
                <dt className="text-hmm-muted">{T.phone}</dt><dd className="m-0 font-medium">{g.phone || '—'}</dd>
              </dl>
            </div>
          </Section>

          <Section title={T.club}>
            <div className={box}>
              <div className="flex items-center gap-2.5 py-1 text-[13.5px]">
                <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-[10px] bg-hmm-navy-soft text-hmm-navy"><Icon className="h-[15px] w-[15px]">{CLUB}</Icon></span>
                <b className="min-w-0 truncate font-bold">{clubName}</b>
              </div>
            </div>
          </Section>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-hmm-line px-6 py-4 max-[641px]:px-[18px]">
          <Link
            href={`${CHAMPION_GATEKEEPERS_PATH}/${g.id}`}
            className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-4 text-[13.5px] font-semibold text-hmm-ink transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
          >
            <Icon>{EXPAND}</Icon>{T.openFull}
          </Link>
        </div>
      </div>
    </>
  )
}

function Tile({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-hmm-glass-line bg-hmm-hover px-3.5 py-3">
      <b className="truncate font-[family-name:var(--font-hmm-display)] text-[22px] font-extrabold leading-[1.3] tracking-[-0.02em] tabular-nums">{value}</b>
      <span className="truncate text-[12px] text-hmm-muted" title={label}>{label}</span>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted">{title}</h3>
      {children}
    </section>
  )
}
