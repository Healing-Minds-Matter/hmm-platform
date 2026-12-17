// Every word the Champion frame shows (menu, top bar, notifications, account
// menu, log-out pop-up). English only at launch; kept together here, with
// {placeholders} instead of joined-up sentences, so Sinhala and Tamil can be
// added later without touching the components.

export const SHELL_TEXT = {
  brand: 'Healing Minds Matter',
  portal: 'Champion portal',
  role: 'Champion',
  nav: {
    label: 'Main navigation',
    dashboard: 'Dashboard',
    myClub: 'My club',
    gatekeepers: 'Gatekeepers',
    certifications: 'Certifications',
    outreach: 'Outreach',
    events: 'Events',
    announcements: 'Announcements',
    resources: 'Resources',
    open: 'Open menu',
    collapse: 'Collapse menu',
    expand: 'Expand menu',
  },
  theme: {
    toLight: 'Switch to light mode',
    toDark: 'Switch to dark mode',
    light: 'Light mode',
    dark: 'Dark mode',
  },
  help: { title: 'Help', label: 'Help for this page' },
  notifications: {
    title: 'Notifications',
    unread: 'Notifications, {n} unread',
    newCount: '{n} new',
    isNew: 'New',
    empty: 'You’re all caught up.',
    justNow: 'just now',
    minutes: '{n} min ago',
    hours: '{n} h ago',
    yesterday: 'yesterday',
    days: '{n} days ago',
  },
  account: {
    menu: 'Account menu',
    profile: 'My profile',
    dashboard: 'Dashboard',
    logOut: 'Log out',
  },
  logOut: {
    title: 'Log out of HMM?',
    body: 'You’ll need to sign in again to continue.',
    cancel: 'Cancel',
    confirm: 'Log out',
    busy: 'Logging out…',
  },
} as const

/** Sign-in pages: only the words the Champion design adds. The rest is shared with Super Admin. */
export const AUTH_TEXT = {
  setupLinkNote: 'The link in your welcome email works once and expires after {hours} hours.',
} as const

/** Puts values into a text's {placeholders}. */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole))
}

/** How long ago a notification arrived, in words. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const t = SHELL_TEXT.notifications
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000))
  if (mins < 1) return t.justNow
  if (mins < 60) return fill(t.minutes, { n: mins })
  const hours = Math.round(mins / 60)
  if (hours < 24) return fill(t.hours, { n: hours })
  const days = Math.round(hours / 24)
  return days === 1 ? t.yesterday : fill(t.days, { n: days })
}
