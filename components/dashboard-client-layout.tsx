'use client'

import { useState, useCallback, useEffect, useRef, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { helpHrefFor } from '@/lib/help/topics'
import { SHOW_HEADER_SEARCH } from '@/lib/header-search'
import { SUPER_ADMIN_MANUAL } from '@/lib/help/manual-super-admin'
import { CHAMPION_MANUAL } from '@/lib/help/manual-champion'
import { useSessionTimeout } from '@/hooks/use-session-timeout'
import { SessionTimeoutModal } from '@/components/session-timeout-modal'
import { NotificationBell, type BellNotification } from '@/components/notification-bell'
import { ModalOverlay } from '@/components/modal-overlay'
import { MobileNavDrawer } from '@/components/mobile-nav-drawer'
import { logoutAction, sessionHeartbeatAction, sessionTimeoutLogoutAction } from '@/actions/auth'
import { SIDEBAR_COOKIE, rememberCookie } from '@/lib/theme'

interface Profile {
  full_name: string
  role: 'super_admin' | 'champion' | 'gatekeeper'
}

// ── Sidebar icons (24px line icons from the redesign) ─────────────────────────

const PATHS = {
  dash: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  clubs: <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />,
  champ: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  gk: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>,
  cert: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  ev: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  res: <path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2h13" />,
  ann: <><path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z" /><path d="M16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14" /></>,
  perm: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  left: <path d="m15 18-6-6 6-6" />,
  right: <path d="m9 18 6-6-6-6" />,
} as const

type IconName = keyof typeof PATHS

function Icon({ name, className = 'h-[18px] w-[18px]' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none ${className}`}>
      {PATHS[name]}
    </svg>
  )
}

// ── Navigation (grouped into sections, as in the redesign) ────────────────────

type NavItem = { href: string; label: string; icon: IconName; exact?: boolean }
type NavSection = { label?: string; items: NavItem[] }

const SUPER_ADMIN_NAV: NavSection[] = [
  { items: [{ href: '/super-admin', label: 'Dashboard', icon: 'dash', exact: true }] },
  {
    label: 'People & clubs',
    items: [
      { href: '/super-admin/clubs', label: 'Clubs', icon: 'clubs' },
      { href: '/super-admin/champions', label: 'Champions', icon: 'champ' },
      { href: '/super-admin/gatekeepers', label: 'Gatekeepers', icon: 'gk' },
      { href: '/super-admin/certifications', label: 'Certifications', icon: 'cert' },
    ],
  },
  {
    label: 'Outreach',
    items: [
      { href: '/super-admin/events', label: 'Events', icon: 'ev' },
      { href: '/super-admin/resources', label: 'Resources', icon: 'res' },
      { href: '/super-admin/announcements', label: 'Announcements', icon: 'ann' },
    ],
  },
  { label: 'Settings', items: [{ href: '/super-admin/permissions', label: 'Permissions', icon: 'perm' }] },
]

// The Champion portal isn't part of this redesign yet; it gets the same frame
// with its own pages, in the same order as before.
const CHAMPION_NAV: NavSection[] = [
  { items: [{ href: '/champion', label: 'Dashboard', icon: 'dash', exact: true }] },
  {
    label: 'My club',
    items: [
      { href: '/champion/gatekeepers', label: 'Gatekeepers', icon: 'gk' },
      { href: '/champion/certifications', label: 'Certifications', icon: 'cert' },
    ],
  },
  {
    label: 'Outreach',
    items: [
      { href: '/champion/events', label: 'Events', icon: 'ev' },
      { href: '/champion/announcements', label: 'Announcements', icon: 'ann' },
      { href: '/champion/resources', label: 'Resources', icon: 'res' },
    ],
  },
]

function SideNavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname()
  const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex items-center gap-3 whitespace-nowrap rounded-[10px] px-2.5 py-[9px] text-[14px] transition-[background,color,transform] duration-200 focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus ${
        collapsed ? 'justify-center px-0 py-[11px]' : 'hover:translate-x-0.5'
      } ${
        active
          ? 'bg-hmm-navy-soft font-semibold text-hmm-navy'
          : 'font-medium text-hmm-ink-2 hover:bg-hmm-subtle hover:text-hmm-ink'
      }`}
    >
      <Icon name={item.icon} />
      <span className={collapsed ? 'sr-only' : ''}>{item.label}</span>
      {/* Collapsed: the name shows in a small label on hover / keyboard focus. */}
      {collapsed && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-lg bg-hmm-ink px-2.5 py-1.5 text-[12.5px] font-medium text-hmm-page opacity-0 shadow-hmm-lg transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
        >
          {item.label}
        </span>
      )}
    </Link>
  )
}

/** Logo, "Healing Minds Matter" and which portal this is. */
function Brand({ homeHref, portalLabel, collapsed }: { homeHref: string; portalLabel: string; collapsed: boolean }) {
  return (
    <Link
      href={homeHref}
      className={`flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-0.5 focus:outline-none focus-visible:outline-2 focus-visible:outline-hmm-focus ${collapsed ? 'justify-center px-0' : ''}`}
    >
      <Image
        src="/logo-mark.png"
        alt="Healing Minds Matter"
        width={36}
        height={36}
        priority
        className="h-9 w-9 flex-none rounded-[10px] shadow-[0_4px_12px_-6px_rgba(244,172,30,.9)]"
      />
      {!collapsed && (
        <span className="min-w-0 whitespace-nowrap">
          <span className="block font-[family-name:var(--font-jakarta)] text-[15px] font-extrabold leading-[1.15] tracking-[-0.01em] text-hmm-ink">
            Healing Minds Matter
          </span>
          <span className="block text-[11.5px] text-hmm-muted">{portalLabel}</span>
        </span>
      )}
    </Link>
  )
}

function NavSections({ sections, collapsed }: { sections: NavSection[]; collapsed: boolean }) {
  return (
    <div className={`-mx-1 flex min-h-0 flex-1 flex-col gap-[22px] px-1 ${collapsed ? 'overflow-visible' : 'overflow-y-auto'}`}>
      {sections.map((section, i) => (
        <div key={section.label ?? i}>
          {section.label && (
            <div
              className={
                collapsed
                  ? 'mx-2.5 mb-2.5 mt-1 h-px overflow-hidden bg-hmm-line text-transparent'
                  : 'mb-1.5 whitespace-nowrap px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
              }
            >
              {section.label}
            </div>
          )}
          <nav aria-label={section.label ?? 'Dashboard'} className="flex flex-col gap-0.5">
            {section.items.map(item => (
              <SideNavLink key={item.href} item={item} collapsed={collapsed} />
            ))}
          </nav>
        </div>
      ))}
    </div>
  )
}

/** Desktop (1024px and wider). Phones and tablets use MobileNavDrawer instead. */
function Sidebar({
  sections,
  homeHref,
  portalLabel,
  collapsed,
  onToggleCollapsed,
}: {
  sections: NavSection[]
  homeHref: string
  portalLabel: string
  collapsed: boolean
  onToggleCollapsed: () => void
}) {
  return (
    <aside
      id="hmm-sidebar"
      aria-label="Main navigation"
      className={`hmm-chrome hmm-glass relative z-30 hidden flex-shrink-0 flex-col gap-[22px] border-r border-hmm-glass-line pb-4 pt-5 font-[family-name:var(--font-inter)] transition-[width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] lg:flex ${
        collapsed ? 'w-20 px-3' : 'w-[248px] px-3.5'
      }`}
    >
      {/* Collapse to icons; the choice is remembered (lib/theme.ts). */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
        aria-expanded={!collapsed}
        aria-controls="hmm-sidebar"
        className="absolute -right-3.5 top-[18px] z-10 grid h-7 w-7 place-items-center rounded-full border border-hmm-line-strong bg-hmm-surface text-hmm-ink-2 hover:text-hmm-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
      >
        <Icon name={collapsed ? 'right' : 'left'} className="h-[15px] w-[15px]" />
      </button>

      <Brand homeHref={homeHref} portalLabel={portalLabel} collapsed={collapsed} />
      <NavSections sections={sections} collapsed={collapsed} />
    </aside>
  )
}

function getInitials(name: string): string {
  return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
}

function ProfileMenu({ fullName, roleLabel, initials, profileHref }: { fullName: string; roleLabel: string; initials: string; profileHref: string }) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [confirmLogout, setConfirmLogout] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // Focus returns here after the logout confirm closes (its Log out menu item is gone by then).
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  // Focus the safe choice when the confirmation opens.
  useEffect(() => { if (confirmLogout) cancelRef.current?.focus() }, [confirmLogout])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={menuButtonRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-lg group"
      >
        {/* Phones (under 640px): initials only, so the header fits at 375px. */}
        <span className="sr-only sm:hidden">{fullName}, {roleLabel}</span>
        <div className="hidden text-right sm:block">
          <div className="text-[13px] font-bold text-[#0F172A] group-hover:text-[#F5A623] transition-colors">{fullName}</div>
          <div className="mt-0.5 flex justify-end">
            <span className="rounded-full bg-[#F4AC1E] px-1.5 py-[1px] text-[8px] font-extrabold uppercase tracking-wide text-[#022C51]">
              {roleLabel}
            </span>
          </div>
        </div>
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#012C51] text-xs font-bold text-white shadow-[0_0_0_2px_#DBEAFE] group-hover:bg-[#F5A623] group-hover:text-on-amber transition-colors">
          {initials}
        </div>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-48 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white py-1.5 shadow-lg"
        >
          <Link
            href={profileHref}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-gray-50"
          >
            My Profile
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => { setOpen(false); setConfirmLogout(true) }}
            className="flex w-full items-center px-4 py-2 text-left text-sm font-medium text-[#0F172A] hover:bg-gray-50"
          >
            Logout
          </button>
        </div>
      )}

      {/* Sheet row 8: confirm before signing out. Cancel keeps the user signed in.
          Rendered into <body>: the header's backdrop blur would otherwise trap
          the fixed overlay inside the header. */}
      {confirmLogout && createPortal(
        <ModalOverlay onClose={() => { if (!isPending) setConfirmLogout(false) }} returnFocusRef={menuButtonRef}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="mx-auto w-full max-w-[400px] overflow-hidden rounded-2xl bg-white shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)] font-[family-name:var(--font-inter)]"
          >
            <h2 id="logout-confirm-title" className="px-6 pb-4 pt-6 text-[18px] font-bold leading-[24px] text-[#0F172A]">Log out of HMM?</h2>
            <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] px-6 py-4">
              <button
                ref={cancelRef}
                type="button"
                disabled={isPending}
                onClick={() => setConfirmLogout(false)}
                className="flex h-10 items-center rounded-lg bg-[#F1F5F9] px-4 text-[13px] font-medium text-[#0F172A] transition-colors hover:bg-[#E2E8F0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#265BA2] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => startTransition(() => logoutAction())}
                className="flex h-10 items-center rounded-lg bg-[#012C51] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#022C51]/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#265BA2] focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {isPending ? 'Logging out…' : 'Log out'}
              </button>
            </div>
          </div>
        </ModalOverlay>,
        document.body,
      )}
    </div>
  )
}

// ── Main component ─────────────────────────────────────────────────────────────

export function DashboardClientLayout({
  children,
  profile,
  bell,
  signedInAt,
  initialSidebarCollapsed,
}: {
  children: React.ReactNode
  profile: Profile
  bell: { notifications: BellNotification[]; unread: number }
  signedInAt: number | null
  initialSidebarCollapsed: boolean
}) {
  const [, startTransition]  = useTransition()
  const [collapsed, setCollapsed] = useState(initialSidebarCollapsed)
  // Fix Q1: phone/tablet menu (below 1024px the sidebar is hidden).
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  // Story 1.4 Sc04 / sheet row 5: idle (30 min) or maximum (12 h) sign-out
  // goes to the user's own login page with ?error=session_expired.
  const handleTimeout = useCallback(() => {
    startTransition(() => sessionTimeoutLogoutAction())
  }, [])
  const handleHeartbeat = useCallback(() => { void sessionHeartbeatAction() }, [])

  const { showWarning, secondsLeft, stayActive } = useSessionTimeout({
    signedInAt,
    onTimeout:   handleTimeout,
    onHeartbeat: handleHeartbeat,
  })

  const isSuperAdmin = profile.role === 'super_admin'
  const sections = isSuperAdmin ? SUPER_ADMIN_NAV : CHAMPION_NAV
  const homeHref = isSuperAdmin ? '/super-admin' : '/champion'
  const portalLabel = isSuperAdmin ? 'Admin portal' : 'Champion portal'
  const pathname = usePathname()
  const helpHref = helpHrefFor(isSuperAdmin ? SUPER_ADMIN_MANUAL : CHAMPION_MANUAL, pathname)

  const roleLabel = isSuperAdmin ? 'Super Admin' : 'Champion'
  const initials  = getInitials(profile.full_name)

  const toggleCollapsed = () => {
    const next = !collapsed
    rememberCookie(SIDEBAR_COOKIE, next ? 'mini' : 'full')
    setCollapsed(next)
  }

  return (
    <div className="relative flex h-screen overflow-hidden bg-hmm-page">
      {/* Portal redesign: soft moving shapes behind the frosted sidebar. */}
      <div className="hmm-orbs" aria-hidden="true"><i /><i /><i /><i /><i /></div>

      {/* ── Sidebar (desktop, 1024px and wider) ── */}
      <Sidebar
        sections={sections}
        homeHref={homeHref}
        portalLabel={portalLabel}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
      />

      {/* ── Phone/tablet menu: same logo and links as the sidebar ── */}
      <MobileNavDrawer open={menuOpen} onClose={closeMenu} returnFocusRef={menuButtonRef}>
        <div className="flex flex-col gap-[22px] px-3.5 pb-4">
          <Brand homeHref={homeHref} portalLabel={portalLabel} collapsed={false} />
          <NavSections sections={sections} collapsed={false} />
        </div>
      </MobileNavDrawer>

      {/* ── Main area ── */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top header */}
        <header className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-gray-100 bg-white/95 px-4 py-4 lg:gap-6 lg:px-8 backdrop-blur font-[family-name:var(--font-inter)]">
          {/* Left: global search (presentational — not wired to a search backend yet).
              Hidden until search is built (Fix O); flip SHOW_HEADER_SEARCH in
              lib/header-search.ts to bring it back.
              No page title here — matches Figma exactly; each page is expected to carry
              its own heading going forward, the way Dashboard's "Executive Overview" does. */}
          {/* Phones/tablets: opens the slide-out menu (Fix Q1). */}
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            className="-ml-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#265BA2] lg:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            </svg>
          </button>

          {SHOW_HEADER_SEARCH && (
          <div className="flex min-w-0 max-w-lg flex-1 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F9F9F9] px-4 py-2.5">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="flex-shrink-0" aria-hidden="true">
              <circle cx="6" cy="6" r="5" stroke="#64748B" strokeWidth="1.3" />
              <path d="M13 13 9.5 9.5" stroke="#64748B" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              placeholder="Search Champions, Gatekeepers, clubs…"
              aria-label="Search"
              className="w-full min-w-0 bg-transparent text-[13px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
            />
          </div>
          )}

          {/* Right: help + notifications + divider + name/role/avatar.
              ml-auto keeps it on the right while the search box is hidden. */}
          <div className="ml-auto flex flex-shrink-0 items-center gap-3">
            <div className="flex items-center gap-1">
              {/* Sheet row 55: Help opens the user manual for this role, at the
                  section about the current page. */}
              <Link
                href={helpHref}
                aria-label="Help for this page"
                title="Help"
                className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#265BA2]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/help-circle.svg" alt="" width={15} height={15} />
              </Link>
              <NotificationBell notifications={bell.notifications} unread={bell.unread} />
            </div>
            <div className="h-6 w-px bg-[#E2E8F0]" />
            <ProfileMenu
              fullName={profile.full_name}
              roleLabel={roleLabel}
              initials={initials}
              profileHref={profile.role === 'super_admin' ? '/super-admin/profile' : '/champion/profile'}
            />
          </div>
        </header>

        {/* Content */}
        <main tabIndex={-1} className="hmm-main flex-1 overflow-auto outline-none">
          {children}
        </main>
      </div>

      {showWarning && (
        <SessionTimeoutModal
          secondsLeft={secondsLeft}
          onStayActive={stayActive}
        />
      )}
    </div>
  )
}
