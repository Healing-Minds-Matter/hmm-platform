// Super Admin dashboard: the four figures at the top (portal redesign, Nov 2026).
// Pure functions over rows the server has already read, so the rules are
// testable. People counted are the dashboard's usual set: active Gatekeepers
// and Champions in active clubs. Certification status uses the same rules as
// every other screen (personCertStatus in lib/cert-summary.ts), whatever the
// certification type.

import { certifiedThisMonth, personCertStatus, type CurrentCert } from '@/lib/cert-summary'

export type KpiInput = {
  /** Today in Sri Lanka time, YYYY-MM-DD (lib/org-date.ts). */
  today: string
  clubs: { id: string; is_active: boolean }[]
  /** Active Gatekeepers in active clubs. */
  gatekeeperIds: string[]
  /** Active Champions in active clubs, with the month (YYYY-MM, Sri Lanka time) their account was created. */
  champions: { id: string; createdMonth: string }[]
  certsByHolder: Map<string, CurrentCert[]>
}

export type MonthCount = { month: string; count: number }

export type DashboardKpis = {
  clubs: { active: number; total: number; paused: number }
  gatekeepers: { certified: number; total: number; newlyCertifiedThisMonth: number }
  champions: { active: number; newThisMonth: number; perMonth: MonthCount[] }
  /** Gatekeepers by their overall certification status; the four add up to `total`. */
  health: { valid: number; expiringSoon: number; expired: number; none: number; total: number; certifiedPct: number | null }
}

/** The `count` months ending with the month of `today`, oldest first, as YYYY-MM. */
export function lastMonths(today: string, count: number): string[] {
  const [y, m] = today.split('-').map(Number)
  const out: string[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1))
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

/** One decimal place; null when there is nobody to count (a percentage of zero people isn't a real figure). */
export function percent(part: number, whole: number): number | null {
  if (whole <= 0) return null
  return Math.round((part / whole) * 1000) / 10
}

export function dashboardKpis(input: KpiInput): DashboardKpis {
  const activeClubs = input.clubs.filter(c => c.is_active).length
  const thisMonth = input.today.slice(0, 7)

  let valid = 0
  let expiringSoon = 0
  let expired = 0
  let none = 0
  for (const id of input.gatekeeperIds) {
    const s = personCertStatus(true, input.certsByHolder.get(id))
    if (s === 'certified') valid++
    else if (s === 'expiring_soon') expiringSoon++
    else if (s === 'expired') expired++
    else none++
  }
  const total = input.gatekeeperIds.length
  // Still certified while a certificate is expiring soon (same as certifiedFigures).
  const certified = valid + expiringSoon

  const months = lastMonths(input.today, 7)
  const perMonth = months.map(month => ({ month, count: input.champions.filter(c => c.createdMonth === month).length }))

  return {
    clubs: { active: activeClubs, total: input.clubs.length, paused: input.clubs.length - activeClubs },
    gatekeepers: {
      certified,
      total,
      newlyCertifiedThisMonth: certifiedThisMonth(input.certsByHolder, input.gatekeeperIds, `${thisMonth}-01`),
    },
    champions: {
      active: input.champions.length,
      newThisMonth: input.champions.filter(c => c.createdMonth === thisMonth).length,
      perMonth,
    },
    health: { valid, expiringSoon, expired, none, total, certifiedPct: percent(certified, total) },
  }
}
