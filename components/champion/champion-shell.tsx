'use client'

// The frame around every Champion page: sidebar, top bar and phone menu, as in
// Design/champion-portal-v2/pages. Only the look lives here. The session
// limits, the remembered sidebar choice and the phone menu's open state come
// from components/dashboard-client-layout.tsx, which both portals share.

import { useState, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { Icon } from '@/components/hmm/ui'
import { MobileNavDrawer } from '@/components/mobile-nav-drawer'
import type { BellNotification } from '@/components/notification-bell'
import { SHELL_TEXT } from '@/lib/champion/text'
import { DARK_CLASS, THEME_COOKIE, rememberCookie, type Theme } from '@/lib/theme'
import { AccountMenu } from './account-menu'
import { ChampionBell } from './champion-bell'
import { CI, type ShellIcon } from './shell-icons'
import { ICON_BTN } from './shell-styles'

const T = SHELL_TEXT

type NavItem = { href: string; label: string; icon: ShellIcon; exact?: boolean }
const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [{ href: '/champion', label: T.nav.dashboard, icon: 'dash', exact: true }] },
  {
    label: T.nav.myClub,
    items: [
      { href: '/champion/gatekeepers', label: T.nav.gatekeepers, icon: 'gk' },
      { href: '/champion/certifications', label: T.nav.certifications, icon: 'cert' },
    ],
  },
  {
    label: T.nav.outreach,
    items: [
      { href: '/champion/events', label: T.nav.events, icon: 'ev' },
      { href: '/champion/announcements', label: T.nav.announcements, icon: 'ann' },
      { href: '/champion/resources', label: T.nav.resources, icon: 'res' },
    ],
  },
]

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname()
  const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex items-center gap-3 whitespace-nowrap rounded-[10px] text-[14px] transition-[background,color,transform] duration-200 focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hmm-focus ${
        collapsed ? 'justify-center py-[11px]' : 'px-2.5 py-[9px] hover:translate-x-0.5'
      } ${
        active
          ? 'bg-hmm-navy-soft font-semibold text-hmm-navy'
          : 'font-medium text-hmm-ink-2 hover:bg-hmm-subtle hover:text-hmm-ink'
      }`}
    >
      <Icon className="h-[18px] w-[18px] flex-none">{CI[item.icon]}</Icon>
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

/** Logo and page links: the sidebar's content, and the phone menu's. */
function NavContent({ collapsed }: { collapsed: boolean }) {
  return (
    <>
      <Link
        href="/champion"
        className={`flex min-w-0 items-center gap-2.5 rounded-lg py-0.5 focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${collapsed ? 'justify-center' : 'px-2'}`}
      >
        <Image
          src="/logo-mark.png"
          alt={T.brand}
          width={36}
          height={36}
          priority
          className="h-9 w-9 flex-none rounded-[10px] shadow-[0_4px_12px_-6px_rgba(244,172,30,.9)]"
        />
        {!collapsed && (
          <span className="min-w-0 whitespace-nowrap">
            <span aria-hidden="true" className="block font-hmm-display text-[15px] font-extrabold leading-[1.15] tracking-[-0.01em] text-hmm-ink">{T.brand}</span>
            <span className="block text-[11.5px] text-hmm-muted">{T.portal}</span>
          </span>
        )}
      </Link>

      <div className={`-mx-1 flex min-h-0 flex-1 flex-col gap-[22px] px-1 ${collapsed ? 'overflow-visible' : 'overflow-y-auto'}`}>
        {NAV.map((section, i) => (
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
            <nav aria-label={section.label ?? T.nav.dashboard} className="flex flex-col gap-0.5">
              {section.items.map(item => <NavLink key={item.href} item={item} collapsed={collapsed} />)}
            </nav>
          </div>
        ))}
      </div>
    </>
  )
}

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
      aria-label={theme === 'dark' ? T.theme.toLight : T.theme.toDark}
      title={theme === 'dark' ? T.theme.light : T.theme.dark}
      className={ICON_BTN}
    >
      <Icon className="h-[19px] w-[19px]">{theme === 'dark' ? CI.sun : CI.moon}</Icon>
    </button>
  )
}

export function ChampionShell({
  children,
  fullName,
  bell,
  helpHref,
  initialTheme,
  collapsed,
  onToggleCollapsed,
  menuOpen,
  onOpenMenu,
  onCloseMenu,
  menuButtonRef,
}: {
  children: ReactNode
  fullName: string
  bell: { notifications: BellNotification[]; unread: number }
  /** The Help section about the current page. */
  helpHref: string
  initialTheme: Theme
  collapsed: boolean
  onToggleCollapsed: () => void
  menuOpen: boolean
  onOpenMenu: () => void
  onCloseMenu: () => void
  menuButtonRef: RefObject<HTMLButtonElement | null>
}) {
  return (
    // data-portal switches on the Champion colours (app/champion-theme.css).
    <div data-portal="champion" className="relative flex h-screen overflow-hidden bg-hmm-page font-hmm-ui">
      <div className="hmm-orbs" aria-hidden="true"><i /><i /><i /><i /><i /></div>

      {/* Desktop (1024px and wider). Phones and tablets use the slide-out menu. */}
      <aside
        id="hmm-sidebar"
        aria-label={T.nav.label}
        className={`hmm-chrome hmm-glass relative z-30 hidden flex-shrink-0 flex-col gap-[22px] border-r border-hmm-glass-line pb-4 pt-5 transition-[width] duration-[280ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none lg:flex ${
          collapsed ? 'w-20 px-3' : 'w-[248px] px-3.5'
        }`}
      >
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? T.nav.expand : T.nav.collapse}
          aria-expanded={!collapsed}
          aria-controls="hmm-sidebar"
          className="absolute -right-3.5 top-[18px] z-10 grid h-7 w-7 place-items-center rounded-full border border-hmm-line-strong bg-hmm-surface text-hmm-ink-2 focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
        >
          <Icon className="h-[15px] w-[15px]">{collapsed ? CI.right : CI.left}</Icon>
        </button>
        <NavContent collapsed={collapsed} />
      </aside>

      <MobileNavDrawer open={menuOpen} onClose={onCloseMenu} returnFocusRef={menuButtonRef}>
        <div className="flex flex-col gap-[22px] px-3.5 pb-4">
          <NavContent collapsed={false} />
        </div>
      </MobileNavDrawer>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* z-30: above the page so the bell list and account menu cover it, below
            the slide-out menu (z-40/50) and pop-ups (HMM-445). */}
        <header className="hmm-chrome hmm-glass relative z-30 flex flex-shrink-0 items-center gap-3 border-b border-hmm-glass-line px-4 py-3 text-hmm-ink max-sm:gap-1 sm:px-7">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={onOpenMenu}
            aria-label={T.nav.open}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            className={`${ICON_BTN} lg:hidden`}
          >
            <Icon className="h-[19px] w-[19px]">{CI.menu}</Icon>
          </button>

          {/* The prototype's "Search your Gatekeepers" box and its language switch
              are left out on purpose: search isn't built, and launch is English only. */}
          <div className="ml-auto flex flex-shrink-0 items-center gap-1.5 max-sm:gap-0">
            <ThemeToggle initialTheme={initialTheme} />
            <Link href={helpHref} aria-label={T.help.label} title={T.help.title} className={ICON_BTN}>
              <Icon className="h-[19px] w-[19px]">{CI.help}</Icon>
            </Link>
            <ChampionBell notifications={bell.notifications} unread={bell.unread} />
            <AccountMenu fullName={fullName} />
          </div>
        </header>

        <main tabIndex={-1} className="hmm-main flex-1 overflow-auto outline-none">
          {children}
        </main>
      </div>
    </div>
  )
}
