'use client'

import { useState, useCallback, useEffect, useRef, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { helpHrefFor } from '@/lib/help/topics'
import { SHOW_HEADER_SEARCH } from '@/lib/header-search'
import { SUPER_ADMIN_MANUAL } from '@/lib/help/manual-super-admin'
import { CHAMPION_MANUAL } from '@/lib/help/manual-champion'
import { useSessionTimeout } from '@/hooks/use-session-timeout'
import { SessionTimeoutModal } from '@/components/session-timeout-modal'
import { MaxSessionNotice } from '@/components/max-session-notice'
import { NotificationBell, type BellNotification } from '@/components/notification-bell'
import { ModalOverlay } from '@/components/modal-overlay'
import { MobileNavDrawer } from '@/components/mobile-nav-drawer'
import { ChampionShell } from '@/components/champion/champion-shell'
import { logoutAction, sessionHeartbeatAction, sessionTimeoutLogoutAction } from '@/actions/auth'
import { DARK_CLASS, SIDEBAR_COOKIE, THEME_COOKIE, rememberCookie, type Theme } from '@/lib/theme'

interface Profile {
  full_name: string
  role: 'super_admin' | 'champion' | 'gatekeeper'
}

// ── Icons (24px line icons from the redesign) ─────────────────────────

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
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7" /><path d="M12 17h.01" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  out: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></>,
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

function SideNavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname()
  const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex items-center gap-3 whitespace-nowrap rounded-[10px] px-2.5 py-[9px] text-[14px] transition-[background,color,transform] duration-200 focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hmm-focus ${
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
      className={`flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-0.5 focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${collapsed ? 'justify-center px-0' : ''}`}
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
        className="absolute -right-3.5 top-[18px] z-10 grid h-7 w-7 place-items-center rounded-full border border-hmm-line-strong bg-hmm-surface text-hmm-ink-2 hover:text-hmm-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
      >
        <Icon name={collapsed ? 'right' : 'left'} className="h-[15px] w-[15px]" />
      </button>

      <Brand homeHref={homeHref} portalLabel={portalLabel} collapsed={collapsed} />
      <NavSections sections={sections} collapsed={collapsed} />
    </aside>
  )
}

// ── Top bar pieces ────────────────────────────────────────────────────────────

const ICON_BTN =
  'relative grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

function ThemeToggle({ initialTheme }: { initialTheme: Theme }) {
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.classList.toggle(DARK_CLASS, next === 'dark')
    rememberCookie(THEME_COOKIE, next)
    setTheme(next)
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
      className={ICON_BTN}
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="h-[19px] w-[19px]" />
    </button>
  )
}

function getInitials(name: string): string {
  return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
}

const MENU_ITEM =
  'flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:bg-hmm-subtle focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hmm-focus'

function ProfileMenu({ fullName, roleLabel, profileHref, homeHref }: { fullName: string; roleLabel: string; profileHref: string; homeHref: string }) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [confirmLogout, setConfirmLogout] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  // Focus returns here after the logout confirm closes (its Log out menu item is gone by then).
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); menuButtonRef.current?.focus() }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative ml-1 border-l border-hmm-line pl-2.5">
      <button
        ref={menuButtonRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
      >
        <span className="hidden leading-[1.25] sm:block">
          <span className="block text-[13px] font-semibold text-hmm-ink">{fullName}</span>
          <span className="block text-[11.5px] text-hmm-muted">{roleLabel}</span>
        </span>
        <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-full border border-hmm-glass-line bg-hmm-navy text-[12.5px] font-semibold text-hmm-surface">
          {getInitials(fullName)}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+8px)] z-50 flex min-w-[200px] flex-col rounded-[14px] border border-hmm-line bg-hmm-surface p-1.5 text-hmm-ink shadow-hmm-lg"
        >
          <Link href={profileHref} role="menuitem" onClick={() => setOpen(false)} className={MENU_ITEM}>
            <Icon name="user" className="h-4 w-4 text-hmm-muted" />My profile
          </Link>
          <Link href={homeHref} role="menuitem" onClick={() => setOpen(false)} className={MENU_ITEM}>
            <Icon name="dash" className="h-4 w-4 text-hmm-muted" />Dashboard
          </Link>
          <hr className="my-1 border-hmm-line" />
          <button
            type="button"
            role="menuitem"
            onClick={() => { setOpen(false); setConfirmLogout(true) }}
            className={`${MENU_ITEM} text-hmm-err`}
          >
            <Icon name="out" className="h-4 w-4" />Log out
          </button>
        </div>
      )}

      {/* Sheet row 8: confirm before signing out. Cancel keeps the user signed in.
          Rendered into <body>: the header's backdrop blur would otherwise trap
          the fixed overlay inside the header. */}
      {confirmLogout && createPortal(
        <ModalOverlay onClose={() => { if (!isPending) setConfirmLogout(false) }} returnFocusRef={menuButtonRef} maxWidth={400}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            aria-describedby="logout-confirm-desc"
            className="hmm-pop w-full rounded-[20px] border border-hmm-line bg-hmm-surface p-6 text-center text-hmm-ink shadow-hmm-lg font-[family-name:var(--font-inter)]"
          >
            <div aria-hidden="true" className="mx-auto mb-3.5 grid h-[52px] w-[52px] place-items-center rounded-full bg-hmm-err-soft text-hmm-err">
              <Icon name="out" className="h-6 w-6" />
            </div>
            <h2 id="logout-confirm-title" className="mb-1.5 font-[family-name:var(--font-inter)] text-[18px] font-bold leading-[1.3] tracking-normal">Log out of HMM?</h2>
            <p id="logout-confirm-desc" className="mb-5 text-[13.5px] leading-[1.55] text-hmm-ink-2">You’ll need to sign in again to continue.</p>
            <div className="flex gap-2.5">
              {/* The safe choice has focus when the pop-up opens (ModalOverlay
                  keeps focus that is already inside it). */}
              <button
                autoFocus
                type="button"
                disabled={isPending}
                onClick={() => setConfirmLogout(false)}
                className="h-[42px] flex-1 rounded-xl border border-hmm-line-strong text-[13.5px] font-semibold text-hmm-ink transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => startTransition(() => logoutAction())}
                className="h-[42px] flex-1 rounded-xl bg-hmm-err text-[13.5px] font-semibold text-white transition-opacity hover:opacity-90 focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus disabled:cursor-progress disabled:opacity-60 [.hmm-dark_&]:text-[#0A1322]"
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
  keepSignedIn,
  initialTheme,
  initialSidebarCollapsed,
}: {
  children: React.ReactNode
  profile: Profile
  bell: { notifications: BellNotification[]; unread: number }
  signedInAt: number | null
  keepSignedIn: boolean
  initialTheme: Theme
  initialSidebarCollapsed: boolean
}) {
  const router = useRouter()
  const [, startTransition]  = useTransition()
  const [collapsed, setCollapsed] = useState(initialSidebarCollapsed)
  // Fix Q1: phone/tablet menu (below 1024px the sidebar is hidden).
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  // Story 1.4 Sc04 / sheet row 5: idle (30 min) or maximum (12 h) sign-out
  // goes to the user's own login page with ?error=session_expired.
  const handleTimeout = useCallback(() => {
    startTransition(async () => {
      // Only returns when a newer "Keep me signed in" sign-in is still valid:
      // reload this tab's limits instead of signing out.
      const result = await sessionTimeoutLogoutAction()
      if (result?.stillSignedIn) router.refresh()
    })
  }, [router])
  const handleHeartbeat = useCallback(() => { void sessionHeartbeatAction() }, [])

  const { showWarning, secondsLeft, stayActive, maxAgeEndsAt, dismissMaxAgeNotice } = useSessionTimeout({
    signedInAt,
    keepSignedIn,
    onTimeout:   handleTimeout,
    onHeartbeat: handleHeartbeat,
  })

  const isSuperAdmin = profile.role === 'super_admin'
  const pathname = usePathname()
  const helpHref = helpHrefFor(isSuperAdmin ? SUPER_ADMIN_MANUAL : CHAMPION_MANUAL, pathname)

  const toggleCollapsed = () => {
    const next = !collapsed
    rememberCookie(SIDEBAR_COOKIE, next ? 'mini' : 'full')
    setCollapsed(next)
  }

  // HMM-573: the idle warning wins if both are due at once.
  const sessionWarning = !showWarning && typeof maxAgeEndsAt === 'number' ? (
    <MaxSessionNotice endsAt={maxAgeEndsAt} onOk={dismissMaxAgeNotice} />
  ) : showWarning && (
    <SessionTimeoutModal
      secondsLeft={secondsLeft}
      onStayActive={stayActive}
      onSignOut={() => startTransition(() => logoutAction())}
    />
  )

  // Champions have their own frame (Design/champion-portal-v2); everything
  // below this is the Super Admin frame.
  if (!isSuperAdmin) {
    return (
      <>
        <ChampionShell
          fullName={profile.full_name}
          bell={bell}
          helpHref={helpHref}
          initialTheme={initialTheme}
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          menuOpen={menuOpen}
          onOpenMenu={() => setMenuOpen(true)}
          onCloseMenu={closeMenu}
          menuButtonRef={menuButtonRef}
        >
          {children}
        </ChampionShell>
        {sessionWarning}
      </>
    )
  }

  const homeHref = '/super-admin'
  const portalLabel = 'Admin portal'

  return (
    <div className="relative flex h-screen overflow-hidden bg-hmm-page">
      {/* Portal redesign: soft moving shapes behind the frosted sidebar. */}
      <div className="hmm-orbs" aria-hidden="true"><i /><i /><i /><i /><i /></div>

      {/* ── Sidebar (desktop, 1024px and wider) ── */}
      <Sidebar
        sections={SUPER_ADMIN_NAV}
        homeHref={homeHref}
        portalLabel={portalLabel}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
      />

      {/* ── Phone/tablet menu: same logo and links as the sidebar ── */}
      <MobileNavDrawer open={menuOpen} onClose={closeMenu} returnFocusRef={menuButtonRef}>
        <div className="flex flex-col gap-[22px] px-3.5 pb-4">
          <Brand homeHref={homeHref} portalLabel={portalLabel} collapsed={false} />
          <NavSections sections={SUPER_ADMIN_NAV} collapsed={false} />
        </div>
      </MobileNavDrawer>

      {/* ── Main area ── */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar. `z-30` (HMM-445): the glass blur gives the bar its own layer, so
            it needs a z-index above the page below (sticky table column, filters) or
            those paint over the bell list and account menu. 30 keeps it under the
            slide-out menu (z-40/50) and pop-ups (z-50). */}
        <header className="hmm-chrome hmm-glass relative z-30 flex flex-shrink-0 items-center gap-3 border-b border-hmm-glass-line px-4 py-3 font-[family-name:var(--font-inter)] text-hmm-ink sm:px-7">
          {/* Phones/tablets: opens the slide-out menu (Fix Q1). */}
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            className={`${ICON_BTN} -ml-1 lg:hidden`}
          >
            <Icon name="menu" className="h-[19px] w-[19px]" />
          </button>

          {/* Global search: hidden until search is built (Fix O); flip
              SHOW_HEADER_SEARCH in lib/header-search.ts to bring it back. */}
          {SHOW_HEADER_SEARCH && (
            <label className="flex h-[38px] min-w-0 max-w-[460px] flex-1 items-center gap-2 rounded-[10px] border border-hmm-line bg-hmm-glass-strong px-3 text-hmm-muted">
              <Icon name="search" className="h-4 w-4" />
              <input
                type="search"
                placeholder="Search gatekeepers, champions, clubs"
                aria-label="Search"
                className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none"
              />
            </label>
          )}

          {/* Right: light/dark, help, notifications and the account menu.
              ml-auto keeps it on the right while the search box is hidden. */}
          <div className="ml-auto flex flex-shrink-0 items-center gap-1.5">
            <ThemeToggle initialTheme={initialTheme} />
            {/* Sheet row 55: Help opens the user manual for this role, at the
                section about the current page. */}
            <Link href={helpHref} aria-label="Help for this page" title="Help" className={ICON_BTN}>
              <Icon name="help" className="h-[19px] w-[19px]" />
            </Link>
            <NotificationBell notifications={bell.notifications} unread={bell.unread} />
            <ProfileMenu
              fullName={profile.full_name}
              roleLabel="Super Admin"
              profileHref="/super-admin/profile"
              homeHref={homeHref}
            />
          </div>
        </header>

        {/* Content */}
        <main tabIndex={-1} className="hmm-main flex-1 overflow-auto outline-none">
          {children}
        </main>
      </div>

      {sessionWarning}
    </div>
  )
}
