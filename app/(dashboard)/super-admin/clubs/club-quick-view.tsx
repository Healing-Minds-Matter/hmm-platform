'use client'

// Clubs list quick-view panel (portal redesign, Dec 2026). Opens on the right
// from a row, the eye button or a card straight away, without waiting for the
// server: the list already has each club's figures (lib/club-list.server.ts, same rules as the
// club page). The open club lives in the URL (`club=<id>`), so Back closes it
// and the link can be shared. The panel opens straight away from local state;
// the URL follows through Next's router (router.push / replace / back), never
// history.pushState / replaceState directly: those leave the router out of
// step, and the next server call from a sheet can then make Next fall back to
// a full page load (HMM-481; same fix as Announcements, HMM-337).
// Pause/Reactivate use the shared ClubStatusConfirm (club page's server actions, unchanged).

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  createContext, useContext, useEffect, useId, useRef, useState,
  type KeyboardEvent, type MouseEvent, type ReactNode,
} from 'react'
import { ClubStatusConfirm, SECONDARY_BTN, STATUS_BTN } from './club-status-confirm'
import { certifiedPct, clubPlace, withQuickView, type ClubListRow } from '@/lib/club-list'
import { ORG_TIME_ZONE } from '@/lib/org-date'

type QuickView = { open: (clubId: string, opener?: HTMLElement | null) => void }
const Ctx = createContext<QuickView | null>(null)

export function useQuickView(): QuickView {
  const qv = useContext(Ctx)
  if (!qv) throw new Error('useQuickView must be used inside <ClubQuickViewProvider>')
  return qv
}

const initials = (name: string) => name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()
const addedOn = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: ORG_TIME_ZONE })
const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
const X = <path d="M6 6l12 12M18 6 6 18" />
const EXPAND = <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
const ALERT = <><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 17h.01" /></>

export function ClubQuickViewProvider({ clubs, children }: { clubs: ClubListRow[]; children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const urlId = searchParams.get('club')
  // The open club, ahead of the URL while the router catches up. When the URL
  // changes from outside (Back/Forward, a link, the Edit sheet), follow it.
  const [clubId, setClubId] = useState(urlId)
  const [seenId, setSeenId] = useState(urlId)
  if (urlId !== seenId) {
    setSeenId(urlId)
    setClubId(urlId)
  }
  const club = clubId ? clubs.find(c => c.id === clubId) ?? null : null
  const opener = useRef<HTMLElement | null>(null)
  const pushed = useRef(false)
  const href = (id: string | null) => withQuickView(`${pathname}?${searchParams.toString()}`, id)

  const open = (id: string, from?: HTMLElement | null) => {
    opener.current = from ?? (document.activeElement as HTMLElement | null)
    pushed.current = true
    setClubId(id)
    router.push(href(id), { scroll: false })
  }

  const close = () => {
    setClubId(null)
    // Opened here and the URL already shows it: step back so Back/Forward stay
    // tidy. Opened from a shared link, or closed before the router caught up:
    // drop the param instead (a step back then would leave the page).
    if (pushed.current && urlId === clubId) {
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
    if (club) wasOpen.current = true
    else if (wasOpen.current) {
      wasOpen.current = false
      if (opener.current?.isConnected) opener.current.focus()
      opener.current = null
    }
  }, [club])

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      {club && <ClubDrawer key={club.id} club={club} onClose={close} />}
    </Ctx.Provider>
  )
}

/**
 * A link to the club page that opens the quick view on a plain click. New-tab
 * and middle clicks still open the full club page.
 */
export function QuickViewLink({ clubId, className, label, children }: { clubId: string; className?: string; label?: string; children: ReactNode }) {
  const { open } = useQuickView()
  return (
    <Link
      href={`/super-admin/clubs/${clubId}`}
      aria-label={label}
      aria-haspopup="dialog"
      className={className}
      onClick={e => {
        if (!isPlainClick(e)) return
        e.preventDefault()
        open(clubId, e.currentTarget)
      }}
    >
      {children}
    </Link>
  )
}

/** A table row that opens the quick view when clicked anywhere outside its own links and buttons. */
export function QuickViewRow({ clubId, className, children }: { clubId: string; className?: string; children: ReactNode }) {
  const { open } = useQuickView()
  function onClick(e: MouseEvent<HTMLTableRowElement>) {
    if ((e.target as HTMLElement).closest('a, button, form, input, select, textarea')) return
    if (window.getSelection()?.toString()) return   // selecting text, not opening
    open(clubId, e.currentTarget.querySelector<HTMLElement>('a'))
  }
  return <tr onClick={onClick} className={className}>{children}</tr>
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

function ClubDrawer({ club, onClose }: { club: ClubListRow; onClose: () => void }) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    closeBtn.current?.focus()
    const raf = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !panel.current) return
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null)
    if (!items.length) return
    const first = items[0], last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const pct = certifiedPct(club)
  const place = clubPlace(club.district)
  const noChampion = club.is_active && club.champions.length === 0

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
          <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-[12px] text-[15px] font-bold ${club.is_active ? 'bg-hmm-amber-tint text-hmm-amber-ink' : 'bg-hmm-subtle text-hmm-muted'}`}>
            {initials(club.name)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-[family-name:var(--font-inter)]! text-[16px] font-semibold! leading-snug tracking-[-0.01em]! text-hmm-ink">{club.name}</h2>
            <p className="mt-0.5 text-[12.5px] text-hmm-muted">{club.club_code ?? '—'} · {place ?? 'No district set'}</p>
            <span className="mt-1.5 inline-block"><StatusPill active={club.is_active} /></span>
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
          <div className="grid grid-cols-2 gap-2.5">
            <Tile value={club.allGatekeepers} label="Total gatekeepers" />
            <Tile value={pct === null ? '—' : `${pct}%`} label="Certification rate" />
            <Tile value={club.champions.length} label="Assigned champions" warn={noChampion} />
            <Tile value={club.upcomingEvents} label="Upcoming events" />
          </div>

          {!club.is_active && (
            <div className="flex items-start gap-2.5 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-3 text-[12.5px] text-hmm-ink-2">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-warn">{ALERT}</Icon>
              <span>This club is paused. Its members can&apos;t use the portal until it&apos;s reactivated. Records are kept.</span>
            </div>
          )}

          <Section title="Champions">
            {club.champions.length ? (
              <ul className="flex flex-col">
                {club.champions.map(name => (
                  <li key={name} className="flex items-center gap-2.5 border-t border-hmm-line py-2 first:border-t-0 first:pt-0 last:pb-0">
                    <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-full bg-hmm-amber-tint text-[10.5px] font-bold text-hmm-amber-ink">{initials(name)}</span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-hmm-ink">{name}</span>
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-hmm-muted">Champion</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`m-0 text-[13px] ${noChampion ? 'font-semibold text-hmm-warn' : 'text-hmm-muted'}`}>No champion assigned yet.</p>
            )}
          </Section>

          <Section title="Contact">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
              <dt className="text-hmm-muted">Email</dt><dd className="m-0 truncate text-hmm-ink">{club.contact_email || '—'}</dd>
              <dt className="text-hmm-muted">Phone</dt><dd className="m-0 text-hmm-ink">{club.contact_phone || '—'}</dd>
              <dt className="text-hmm-muted">Added on</dt><dd className="m-0 text-hmm-ink">{addedOn(club.created_at)}</dd>
            </dl>
          </Section>

          <Section title="Certifications">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
              <dt className="text-hmm-muted">Certified</dt><dd className="m-0 text-hmm-ink tabular-nums">{club.certified} of {club.people}</dd>
              <dt className="text-hmm-muted">Expiring in 90 days</dt><dd className="m-0 text-hmm-ink tabular-nums">{club.expiringSoon}</dd>
            </dl>
          </Section>
        </div>

        {/* Footer */}
        <ClubDrawerFooter club={club} />
      </div>
    </>
  )
}

function ClubDrawerFooter({ club }: { club: ClubListRow }) {
  const [confirm, setConfirm] = useState(false)

  if (confirm) {
    return (
      <div className="border-t border-hmm-line px-5 py-4">
        <ClubStatusConfirm club={club} champions={club.champions.length} gatekeepers={club.gatekeepers} onClose={() => setConfirm(false)} />
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-hmm-line px-5 py-4">
      <button
        type="button"
        onClick={() => setConfirm(true)}
        className={club.is_active ? `${STATUS_BTN} text-hmm-err hover:bg-hmm-err-soft` : SECONDARY_BTN}
      >
        {club.is_active ? 'Pause club' : 'Reactivate club'}
      </button>
      <span className="flex-1" />
      <Link href={`/super-admin/clubs/${club.id}`} className={SECONDARY_BTN}>
        <Icon>{EXPAND}</Icon>Open full page
      </Link>
      {club.is_active && (
        <Link href={`/super-admin/clubs/${club.id}/edit`} className={`${STATUS_BTN} bg-hmm-amber text-hmm-on-amber hover:opacity-90`}>Edit</Link>
      )}
    </div>
  )
}

function Tile({ value, label, warn = false }: { value: ReactNode; label: string; warn?: boolean }) {
  return (
    <div className={`flex flex-col gap-0.5 rounded-xl border px-3.5 py-3 ${warn ? 'border-hmm-warn/40 bg-hmm-warn-soft' : 'border-hmm-line bg-hmm-subtle'}`}>
      <b className={`text-[20px] font-bold tabular-nums ${warn ? 'text-hmm-warn' : 'text-hmm-ink'}`}>{value}</b>
      <span className="text-[12px] text-hmm-muted">{label}</span>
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

/** Active / Paused pill (clubs). People pass inactiveLabel="Inactive". */
export function StatusPill({ active, inactiveLabel = 'Paused' }: { active: boolean; inactiveLabel?: string }) {
  return active ? (
    <span className="inline-flex items-center gap-[5px] whitespace-nowrap rounded-full bg-hmm-ok-soft px-[9px] py-[3px] text-[11.5px] font-semibold text-hmm-ok">
      <i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-[5px] whitespace-nowrap rounded-full bg-hmm-subtle px-[9px] py-[3px] text-[11.5px] font-semibold text-hmm-muted">
      <i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{inactiveLabel}
    </span>
  )
}
