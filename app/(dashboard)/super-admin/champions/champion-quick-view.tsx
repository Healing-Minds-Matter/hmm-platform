'use client'

// Champions list quick-view panel (portal redesign, Dec 2026). Opens on the
// right from a row, a name or the eye button, with no server round trip: the
// list already has each Champion's figures (lib/champion-list.server.ts). The
// open Champion lives in the URL (`champion=<id>`, set with history.pushState,
// which Next keeps in sync), so Back closes it and the link can be shared.
// Same behaviour as the Clubs quick view (../clubs/club-quick-view.tsx).

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type KeyboardEvent, type MouseEvent, type ReactNode,
} from 'react'
import { deactivateChampionAction } from '@/actions/champions'
import { certChipText, listStatusOf, LIST_STATUSES, type ListStatus } from '@/lib/cert-summary'
import { clubCertifiedPct, withChampionQuickView, type ChampionListRow } from '@/lib/champion-list'
import { SECONDARY_BTN, STATUS_BTN } from '../clubs/club-status-confirm'
import { StatusPill } from '../clubs/club-quick-view'

type QuickView = { open: (championId: string, opener?: HTMLElement | null) => void }
const Ctx = createContext<QuickView | null>(null)

function useQuickView(): QuickView {
  const qv = useContext(Ctx)
  if (!qv) throw new Error('useQuickView must be used inside <ChampionQuickViewProvider>')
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

export function ChampionQuickViewProvider({ champions, types: typeList, today, children }: {
  champions: ChampionListRow[]
  types: { id: string; name: string }[]
  today: string
  children: ReactNode
}) {
  const types = useMemo(() => new Map(typeList.map(t => [t.id, t])), [typeList])
  const searchParams = useSearchParams()
  const championId = searchParams.get('champion')
  const champion = championId ? champions.find(c => c.id === championId) ?? null : null
  const opener = useRef<HTMLElement | null>(null)
  const pushed = useRef(false)

  const open = useCallback((id: string, from?: HTMLElement | null) => {
    opener.current = from ?? (document.activeElement as HTMLElement | null)
    pushed.current = true
    window.history.pushState(null, '', withChampionQuickView(window.location.pathname + window.location.search, id))
  }, [])

  const close = useCallback(() => {
    // Opened here: step back so Back/Forward stay tidy. Opened from a shared link: drop the param.
    if (pushed.current) {
      pushed.current = false
      window.history.back()
    } else {
      window.history.replaceState(null, '', withChampionQuickView(window.location.pathname + window.location.search, null))
    }
  }, [])

  // When the panel closes (× / Esc / scrim / Back), return focus to what opened it.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (champion) wasOpen.current = true
    else if (wasOpen.current) {
      wasOpen.current = false
      if (opener.current?.isConnected) opener.current.focus()
      opener.current = null
    }
  }, [champion])

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      {champion && <ChampionDrawer key={champion.id} champion={champion} types={types} today={today} onClose={close} />}
    </Ctx.Provider>
  )
}

/**
 * A link to the champion page that opens the quick view on a plain click.
 * New-tab and middle clicks still open the full champion page.
 */
export function ChampionQuickViewLink({ championId, className, label, title, children }: {
  championId: string; className?: string; label?: string; title?: string; children: ReactNode
}) {
  const { open } = useQuickView()
  return (
    <Link
      href={`/super-admin/champions/${championId}`}
      aria-label={label}
      title={title}
      aria-haspopup="dialog"
      className={className}
      onClick={e => {
        if (!isPlainClick(e)) return
        e.preventDefault()
        open(championId, e.currentTarget)
      }}
    >
      {children}
    </Link>
  )
}

/** A table row that opens the quick view when clicked anywhere outside its own links and buttons. */
export function ChampionQuickViewRow({ championId, className, children }: { championId: string; className?: string; children: ReactNode }) {
  const { open } = useQuickView()
  function onClick(e: MouseEvent<HTMLTableRowElement>) {
    if ((e.target as HTMLElement).closest('a, button, form, input, select, textarea')) return
    if (window.getSelection()?.toString()) return   // selecting text, not opening
    open(championId, e.currentTarget.querySelector<HTMLElement>('a'))
  }
  return <tr onClick={onClick} className={className}>{children}</tr>
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

function ChampionDrawer({ champion, types, today, onClose }: {
  champion: ChampionListRow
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

  const { club } = champion
  const pct = clubCertifiedPct(champion)
  const meta = [champion.title, club?.name].filter(Boolean).join(' · ') || 'No club assigned'
  const certs = [...champion.certs].sort((a, b) => (types.get(a.type_id)?.name ?? '').localeCompare(types.get(b.type_id)?.name ?? ''))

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
          <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-full text-[15px] font-bold ${champion.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-subtle text-hmm-muted'}`}>
            {initials(champion.full_name)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-[family-name:var(--font-inter)]! text-[16px] font-semibold! leading-snug tracking-[-0.01em]! text-hmm-ink">{champion.full_name}</h2>
            <p className="mt-0.5 truncate text-[12.5px] text-hmm-muted">{meta}</p>
            <span className="mt-1.5 inline-block"><StatusPill active={champion.is_active} inactiveLabel="Inactive" /></span>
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
          {!champion.is_active && (
            <div className="flex items-start gap-2.5 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-3 text-[12.5px] text-hmm-ink-2">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-warn">{ALERT}</Icon>
              <span>{champion.deactivation_reason === 'club_deactivated' ? 'Deactivated when club was deactivated' : 'Manually deactivated'}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <Tile value={club ? champion.clubGatekeepers : '—'} label={club ? `Gatekeepers in ${club.name}` : 'Gatekeepers in club'} />
            <Tile value={pct === null ? '—' : `${pct}%`} label="Club certification rate" />
          </div>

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

          <Section title="Assigned club">
            {club ? (
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className={`grid h-8 w-8 flex-none place-items-center rounded-[9px] text-[11px] font-bold ${club.is_active ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-muted'}`}>
                  {initials(club.name)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13.5px]">
                  <b className="font-semibold text-hmm-ink">{club.name}</b>
                  <small className="text-[12px] text-hmm-muted"> · {club.district ?? 'No district'}</small>
                </span>
                <StatusPill active={club.is_active} />
              </div>
            ) : (
              <p className="m-0 text-[13px] text-hmm-muted">No club assigned</p>
            )}
          </Section>

          <Section title="Contact">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
              <dt className="text-hmm-muted">Email</dt><dd className="m-0 truncate text-hmm-ink" title={champion.email}>{champion.email}</dd>
              <dt className="text-hmm-muted">Phone</dt><dd className="m-0 text-hmm-ink">{champion.phone || '—'}</dd>
              {champion.title && <><dt className="text-hmm-muted">Title</dt><dd className="m-0 text-hmm-ink">{champion.title}</dd></>}
            </dl>
          </Section>
        </div>

        {/* Footer */}
        <ChampionDrawerFooter champion={champion} />
      </div>
    </>
  )
}

function ChampionDrawerFooter({ champion }: { champion: ChampionListRow }) {
  const [confirm, setConfirm] = useState(false)
  const deactivateBtn = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  // Back from the question: focus Deactivate again so the keyboard stays in the panel.
  useEffect(() => {
    if (!confirm && refocus.current) {
      refocus.current = false
      deactivateBtn.current?.focus()
    }
  }, [confirm])
  const [error, setError] = useState<string | null>(null)
  const [soleWarning, setSoleWarning] = useState(false)
  const [pending, setPending] = useState(false)
  const href = `/super-admin/champions/${champion.id}`

  // Asks first, then calls the existing deactivateChampionAction unchanged
  // (same checks, audit log and delegation ending). Focus starts on Cancel,
  // so Enter never deactivates by accident.
  if (confirm) {
    return (
      <div className="flex flex-col gap-3 border-t border-hmm-line px-5 py-4">
        <div>
          <p className="m-0 text-[13.5px] font-semibold text-hmm-ink">Deactivate {champion.full_name}?</p>
          <p className="m-0 mt-1 text-[12.5px] text-hmm-ink-2">They won&apos;t be able to sign in until reactivated. Their club and records are kept.</p>
          {error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-semibold text-hmm-err">{error}</p>}
        </div>
        <form
          className="flex flex-wrap justify-end gap-2"
          action={async fd => {
            setPending(true)
            setError(null)
            const result = await deactivateChampionAction(null, fd)
            setPending(false)
            if (result?.error) setError(result.error)
            else {
              setConfirm(false)
              setSoleWarning(!!result?.soleChampion)
            }
          }}
        >
          <input type="hidden" name="champion_id" value={champion.id} />
          <button type="button" autoFocus onClick={() => { refocus.current = true; setConfirm(false); setError(null) }} className={SECONDARY_BTN}>Cancel</button>
          <button type="submit" disabled={pending} className={`${STATUS_BTN} border border-hmm-err/40 bg-hmm-err-soft text-hmm-err hover:border-hmm-err`}>
            {pending ? 'Saving…' : 'Yes, deactivate'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 border-t border-hmm-line px-5 py-4">
      {soleWarning && (
        <p role="status" className="m-0 rounded-xl border border-hmm-warn/40 bg-hmm-warn-soft px-3.5 py-2.5 text-[12.5px] font-semibold text-hmm-warn">
          This champion was the sole active champion in their club. The club now has no active champions.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {champion.is_active && (
          <button ref={deactivateBtn} type="button" onClick={() => setConfirm(true)} className={`${STATUS_BTN} text-hmm-err hover:bg-hmm-err-soft`}>
            Deactivate
          </button>
        )}
        <span className="flex-1" />
        <Link href={href} className={SECONDARY_BTN}>
          <Icon>{EXPAND}</Icon>Open full page
        </Link>
        {champion.is_active ? (
          <Link href={`${href}/edit`} className={`${STATUS_BTN} bg-hmm-amber text-hmm-on-amber hover:opacity-90`}>Edit</Link>
        ) : (
          // Reactivating asks to confirm (or reassign) the club first (Story 8.3).
          <Link href={`${href}/reactivate`} className={`${STATUS_BTN} bg-hmm-amber text-hmm-on-amber hover:opacity-90`}>
            <Icon>{REFRESH}</Icon>Reactivate
          </Link>
        )}
      </div>
    </div>
  )
}

function Tile({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-3">
      <b className="text-[20px] font-bold tabular-nums text-hmm-ink">{value}</b>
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
