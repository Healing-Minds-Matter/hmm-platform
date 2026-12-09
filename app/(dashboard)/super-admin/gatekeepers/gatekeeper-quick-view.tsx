'use client'

// Gatekeepers list quick-view panel (portal redesign, Dec 2026). Opens on the
// right from a row, a name or the eye button straight away, without waiting
// for the server: the list already has each shown Gatekeeper's details. The
// open Gatekeeper lives in the URL (`gatekeeper=<id>`, changed through Next's
// router, never history.pushState / replaceState: HMM-481), so Back closes it
// and the link can be shared (page.tsx then loads that Gatekeeper too, even
// when they're not on the current page).
// Same behaviour as the Champions quick view (../champions/champion-quick-view.tsx).

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  createContext, useContext, useEffect, useId, useMemo, useRef, useState,
  type KeyboardEvent, type MouseEvent, type ReactNode,
} from 'react'
import { certChipText, listStatusOf, LIST_STATUSES, type ListStatus } from '@/lib/cert-summary'
import { languageLabel, withGatekeeperQuickView, type GatekeeperListRow } from '@/lib/gatekeeper-list'
import { Badge } from '@/components/certifications/cert-ui'
import { SECONDARY_BTN, STATUS_BTN } from '../clubs/club-status-confirm'
import { StatusPill } from '../clubs/club-quick-view'
import { GatekeeperDeactivateConfirm } from './gatekeeper-deactivate-confirm'
import { PERSON_CERT_STATUS_LABEL } from './gatekeeper-status'
import { STATUS_TONE } from './status-tone'

type QuickView = { open: (gatekeeperId: string, opener?: HTMLElement | null) => void }
const Ctx = createContext<QuickView | null>(null)

function useQuickView(): QuickView {
  const qv = useContext(Ctx)
  if (!qv) throw new Error('useQuickView must be used inside <GatekeeperQuickViewProvider>')
  return qv
}

const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()
const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
const X = <path d="M6 6l12 12M18 6 6 18" />
const EXPAND = <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
const ALERT = <><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 17h.01" /></>
const REFRESH = <><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>
const SHIELD = <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>

const CERT_TONE: Record<ListStatus, string> = {
  valid: 'bg-hmm-ok-soft text-hmm-ok',
  expiring_soon: 'bg-hmm-warn-soft text-hmm-warn',
  expired: 'bg-hmm-err-soft text-hmm-err',
}

export function GatekeeperQuickViewProvider({ gatekeepers, types: typeList, today, children }: {
  gatekeepers: GatekeeperListRow[]
  types: { id: string; name: string }[]
  today: string
  children: ReactNode
}) {
  const types = useMemo(() => new Map(typeList.map(t => [t.id, t])), [typeList])
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const urlId = searchParams.get('gatekeeper')
  // The open Gatekeeper, ahead of the URL while the router catches up. When the
  // URL changes from outside (Back/Forward, a link, the Edit sheet), follow it.
  const [gatekeeperId, setGatekeeperId] = useState(urlId)
  const [seenId, setSeenId] = useState(urlId)
  if (urlId !== seenId) {
    setSeenId(urlId)
    setGatekeeperId(urlId)
  }
  const gatekeeper = gatekeeperId ? gatekeepers.find(g => g.id === gatekeeperId) ?? null : null
  const opener = useRef<HTMLElement | null>(null)
  const pushed = useRef(false)
  const href = (id: string | null) => withGatekeeperQuickView(`${pathname}?${searchParams.toString()}`, id)

  const open = (id: string, from?: HTMLElement | null) => {
    opener.current = from ?? (document.activeElement as HTMLElement | null)
    pushed.current = true
    setGatekeeperId(id)
    router.push(href(id), { scroll: false })
  }

  const close = () => {
    setGatekeeperId(null)
    // Opened here and the URL already shows it: step back so Back/Forward stay
    // tidy. Opened from a shared link, or closed before the router caught up:
    // drop the param instead (a step back then would leave the page).
    if (pushed.current && urlId === gatekeeperId) {
      pushed.current = false
      router.back()
    } else {
      pushed.current = false
      router.replace(href(null), { scroll: false })
    }
  }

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
      {gatekeeper && <GatekeeperDrawer key={gatekeeper.id} gatekeeper={gatekeeper} types={types} today={today} onClose={close} />}
    </Ctx.Provider>
  )
}

/**
 * A link to the gatekeeper page that opens the quick view on a plain click.
 * New-tab and middle clicks still open the full gatekeeper page.
 */
export function GatekeeperQuickViewLink({ gatekeeperId, className, label, title, children }: {
  gatekeeperId: string; className?: string; label?: string; title?: string; children: ReactNode
}) {
  const { open } = useQuickView()
  return (
    <Link
      href={`/super-admin/gatekeepers/${gatekeeperId}`}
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
export function GatekeeperQuickViewRow({ gatekeeperId, className, children }: { gatekeeperId: string; className?: string; children: ReactNode }) {
  const { open } = useQuickView()
  function onClick(e: MouseEvent<HTMLTableRowElement>) {
    if ((e.target as HTMLElement).closest('a, button, form, input, select, textarea')) return
    if (window.getSelection()?.toString()) return   // selecting text, not opening
    open(gatekeeperId, e.currentTarget.querySelector<HTMLElement>('a'))
  }
  return <tr onClick={onClick} className={className}>{children}</tr>
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

function GatekeeperDrawer({ gatekeeper: g, types, today, onClose }: {
  gatekeeper: GatekeeperListRow
  types: Map<string, { name: string }>
  today: string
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

  // Esc closes the panel wherever focus is (e.g. after a button inside it goes away).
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

  const { club } = g
  const certs = [...g.certs].sort((a, b) => (types.get(a.type_id)?.name ?? '').localeCompare(types.get(b.type_id)?.name ?? ''))

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-[60] bg-[rgba(2,12,27,.45)] backdrop-blur-[2px] transition-opacity duration-200 motion-reduce:transition-none ${shown ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className={`fixed inset-y-0 right-0 z-[61] flex w-[420px] max-w-full flex-col border-l border-hmm-line bg-hmm-surface text-hmm-ink shadow-[-24px_0_60px_-30px_rgba(2,12,27,.5)] transition-transform duration-200 ease-out motion-reduce:transition-none max-sm:w-full ${shown ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-hmm-line px-5 py-[18px]">
          <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-full text-[15px] font-bold ${g.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-subtle text-hmm-muted'}`}>
            {initials(g.full_name)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-[family-name:var(--font-inter)]! text-[16px] font-semibold! leading-snug tracking-[-0.01em]! text-hmm-ink">{g.full_name}</h2>
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px] text-hmm-muted">
              {g.gatekeeper_code && <span className="flex-none rounded-md bg-hmm-subtle px-1.5 py-px font-mono text-[11.5px] text-hmm-ink-2">{g.gatekeeper_code}</span>}
              <span className="truncate">{club?.name ?? 'No club assigned'}</span>
            </p>
            <span className="mt-1.5 inline-block"><Badge tone={STATUS_TONE[g.status]} theme="hmm">{PERSON_CERT_STATUS_LABEL[g.status]}</Badge></span>
          </div>
          <button
            ref={closeBtn}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 flex-none place-items-center rounded-lg text-hmm-muted transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus"
          >
            <Icon>{X}</Icon>
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col gap-[18px] overflow-y-auto px-5 py-[18px]">
          {!g.is_active && (
            <div className="flex items-start gap-2.5 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-3 text-[12.5px] text-hmm-ink-2">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-warn">{ALERT}</Icon>
              <span>{g.deactivation_reason === 'club_deactivated' ? 'Deactivated when club was deactivated' : 'Manually deactivated'}</span>
            </div>
          )}

          <Section title="Certifications">
            {certs.length ? (
              <ul className="flex flex-col">
                {certs.map(c => {
                  const s = listStatusOf(c.status)
                  return (
                    <li key={c.id} className="flex items-center gap-2.5 border-t border-hmm-line py-2 first:border-t-0 first:pt-0 last:pb-0">
                      <span aria-hidden="true" className={`grid h-7 w-7 flex-none place-items-center rounded-lg ${CERT_TONE[s]}`}><Icon className="h-[15px] w-[15px]">{SHIELD}</Icon></span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="truncate text-[13px] font-semibold text-hmm-ink">{types.get(c.type_id)?.name ?? 'Certification'}</b>
                        <small className="text-[12px] text-hmm-muted">{certChipText(c, today)}</small>
                      </span>
                      <span className={`whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold ${CERT_TONE[s]}`}>
                        {LIST_STATUSES.find(x => x.id === s)?.label}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="m-0 text-[13px] text-hmm-muted">No certifications on file.</p>
            )}
          </Section>

          <div className="grid grid-cols-2 gap-2.5">
            <Tile value={certs.length} label="Certifications" />
            <Tile value={languageLabel(g.preferred_language)} label="Preferred language" />
          </div>

          <Section title="Club & champion">
            {club ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className={`grid h-8 w-8 flex-none place-items-center rounded-[9px] text-[11px] font-bold ${club.is_active ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-muted'}`}>
                    {initials(club.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px]">
                    <b className="font-semibold text-hmm-ink">{club.name}</b>
                    {club.code && <small className="text-[12px] text-hmm-muted"> · {club.code}</small>}
                  </span>
                  <StatusPill active={club.is_active} />
                </div>
                <div className="flex items-center gap-2.5 border-t border-hmm-line pt-2.5">
                  <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-full bg-hmm-subtle text-[11px] font-bold text-hmm-ink-2">
                    {g.championName ? initials(g.championName) : '?'}
                  </span>
                  {g.championName ? (
                    <>
                      <span className="min-w-0 flex-1 truncate text-[13.5px] text-hmm-ink">{g.championName}</span>
                      <span className="text-[12px] text-hmm-muted">Champion</span>
                    </>
                  ) : (
                    <span className="min-w-0 flex-1 text-[13px] font-semibold text-hmm-warn">No active champion</span>
                  )}
                </div>
              </div>
            ) : (
              <p className="m-0 text-[13px] text-hmm-muted">No club assigned</p>
            )}
          </Section>

          <Section title="Contact">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
              <dt className="text-hmm-muted">Email</dt><dd className="m-0 truncate text-hmm-ink" title={g.email}>{g.email}</dd>
              <dt className="text-hmm-muted">Phone</dt><dd className="m-0 text-hmm-ink">{g.phone || '—'}</dd>
            </dl>
          </Section>
        </div>

        <GatekeeperDrawerFooter gatekeeper={g} />
      </div>
    </>
  )
}

function GatekeeperDrawerFooter({ gatekeeper }: { gatekeeper: GatekeeperListRow }) {
  const [confirm, setConfirm] = useState(false)
  const deactivateBtn = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  const href = `/super-admin/gatekeepers/${gatekeeper.id}`
  // Back from the question: focus Deactivate again so the keyboard stays in the panel.
  useEffect(() => {
    if (!confirm && refocus.current) {
      refocus.current = false
      deactivateBtn.current?.focus()
    }
  }, [confirm])

  if (confirm) {
    return (
      <div className="border-t border-hmm-line px-5 py-4">
        <GatekeeperDeactivateConfirm
          gatekeeper={gatekeeper}
          onCancel={() => { refocus.current = true; setConfirm(false) }}
          onDone={() => setConfirm(false)}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-hmm-line px-5 py-4">
      {gatekeeper.is_active && (
        <button ref={deactivateBtn} type="button" onClick={() => setConfirm(true)} className={`${STATUS_BTN} text-hmm-err hover:bg-hmm-err-soft`}>
          Deactivate
        </button>
      )}
      <span className="flex-1" />
      <Link href={href} className={SECONDARY_BTN}>
        <Icon>{EXPAND}</Icon>Open full page
      </Link>
      {gatekeeper.is_active ? (
        <Link href={`${href}/edit`} className={`${STATUS_BTN} bg-hmm-amber text-hmm-on-amber hover:opacity-90`}>Edit</Link>
      ) : (
        // Reactivating asks to confirm (or change) the club first.
        <Link href={`${href}/reactivate`} className={`${STATUS_BTN} bg-hmm-amber text-hmm-on-amber hover:opacity-90`}>
          <Icon>{REFRESH}</Icon>Reactivate
        </Link>
      )}
    </div>
  )
}

function Tile({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-3">
      <b className="truncate text-[20px] font-bold tabular-nums text-hmm-ink">{value}</b>
      <span className="truncate text-[12px] text-hmm-muted" title={label}>{label}</span>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted">{title}</h3>
      <div className="rounded-xl border border-hmm-line px-3.5 py-3">{children}</div>
    </section>
  )
}
