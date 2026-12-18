// Every word the Champion frame (menu, top bar, notifications, account menu,
// log-out pop-up) and the redesigned Champion pages show. English only at launch; kept together here, with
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

/** Dashboard (app/(dashboard)/champion/page.tsx). Live wording, plus the few
 *  lines the Champion design adds. */
export const DASHBOARD_TEXT = {
  yourClub: 'Your Club',
  welcome: 'Welcome, {name}',
  intro: 'A center-level view of your club’s Gatekeeper roster, certifications, and upcoming events.',
  keyFigures: 'Key figures',
  kpi: {
    active: 'Active Gatekeepers',
    activeNote: 'Currently active in your club',
    ofTotal: 'of {n}',
    activeGauge: '{pct}% of Gatekeepers active',
    inactive: 'Inactive Gatekeepers',
    inactiveNote: 'Deactivated in your club',
    newThisMonth: 'New This Month',
    newNote: 'Gatekeepers onboarded this month',
    health: 'Certification health',
    certified: 'certified',
    expiringSoon: '{n} expiring soon',
    expired: '{n} expired',
    withNone: '{n} with none',
    includesChampions: 'Includes Champions',
  },
  certifications: {
    title: 'Certifications',
    sub: 'Your club’s active Gatekeepers and Champions, by certification',
    current: 'People with a current certification: {x} of {n}',
    currentWithNew: 'People with a current certification: {x} of {n} (+{m} this month)',
    none: 'No certifications: {x} of {n}',
    table: 'Certifications table',
    type: 'Certification',
    share: 'Share',
    valid: 'Valid',
    expiringSoon: 'Expiring soon',
    expired: 'Expired',
    holders: 'Holders',
    countLink: '{n} {type}, {column}',
    unknownType: 'Unknown type',
    empty: 'No one in your club holds a certification yet.',
  },
  overview: {
    title: 'Gatekeepers Overview',
    sub: 'Active vs. inactive Gatekeepers at a glance',
    total: 'Total Gatekeepers',
    active: 'Active',
    inactive: 'Inactive',
    chart: 'Active {a}, Inactive {i}',
  },
  trend: {
    title: 'Monthly Onboarding Trend',
    sub: 'New Gatekeepers joining your club',
  },
  onboarding: {
    title: 'Onboarding Status',
    sub: 'Added to the system but not yet logged in',
    notLoggedIn: 'Not logged in',
    more: '+{n} more',
    allIn: 'Every active Gatekeeper in your club has logged in at least once.',
  },
  events: {
    upcoming: 'Upcoming in Next 14 Days ({n})',
    upcomingSub: 'Upcoming sessions for your club',
    calendar: 'View Club Calendar',
    noUpcoming: 'No upcoming events in the next 14 days.',
    completed: 'Recently Completed Sessions',
    completedSub: 'Last 30 days',
    noCompleted: 'No sessions completed in the last 30 days.',
    capacity: 'Capacity: {n}',
  },
  loading: 'Loading page…',
} as const

// Gatekeepers list and quick view (redesign step 4). Live wording, laid out as
// in the design; status and certification names come from lib/cert-summary.ts
// and the Gatekeeper status labels.
export const GATEKEEPERS_TEXT = {
  eyebrow: 'My club',
  title: 'Gatekeepers',
  intro: 'Add, edit, and track your club’s Gatekeepers and their certifications.',
  addGatekeeper: 'Add Gatekeeper',
  addToSeveral: 'Add certification to several',
  list: 'Gatekeeper list',
  updating: 'Updating the gatekeeper list…',
  search: 'Search by name, email, phone, or ID...',
  searchLabel: 'Search gatekeepers',
  status: 'Status',
  allStatuses: 'All',
  certification: 'Certification',
  allCertifications: 'All certifications',
  noCertifications: 'No certifications',
  certificationStatus: 'Certification status',
  anyStatus: 'Any status',
  removeFilter: 'Remove filter: {label}',
  clearAll: 'Clear all',
  clearFilters: 'Clear filters',
  noMatches: 'No gatekeepers match your filters.',
  noneYet: 'No gatekeepers yet.',
  col: { gatekeeper: 'Gatekeeper', contact: 'Contact', certifications: 'Certifications', status: 'Status', actions: 'Actions' },
  you: 'You · Champion',
  quickView: 'Quick view: {name}',
  viewMyProfile: 'View my profile',
  edit: 'Edit: {name}',
  reactivate: 'Reactivate: {name}',
  showing: 'Showing {a} to {b} of {n} Gatekeepers',
  showingPeople: 'Showing {a} to {b} of {n} people',
  pages: 'Gatekeeper pages',
  previous: 'Previous',
  next: 'Next',
  page: 'Page {n}',
  ownNote: 'The dashboard figure also counts you. Your own certifications are on your profile.',
  myProfile: 'My Profile',
  qv: {
    close: 'Close',
    inactive: 'Inactive',
    clubDeactivated: 'Deactivated when club was deactivated',
    manual: 'Manually deactivated',
    certifications: 'Certifications',
    none: 'No certifications',
    language: 'Preferred Language',
    contact: 'Contact',
    email: 'Email Address',
    phone: 'Phone Number',
    club: 'Club',
    openFull: 'Open full page',
  },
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
