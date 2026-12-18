// Plain helpers for the redesigned Super Admin Profile page (HMM-349, HMM-475). No
// React, no Supabase: the page and its tests share them.

import type { DashboardKpis } from '@/lib/dashboard-kpis'
import { formatOrgDate } from '@/lib/org-date'

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  champion: 'Champion',
  gatekeeper: 'Gatekeeper',
}

/** Every stored preferred_language value, in display order. The page shows languageOptions(). */
export const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'si', label: 'Sinhala' },
  { value: 'ta', label: 'Tamil' },
] as const

/**
 * Phase 1 is English only (HMM-503), so the Profile page offers English alone.
 * A Super Admin whose saved language is already Sinhala or Tamil still sees that
 * one option, selected, so their stored value never changes without them seeing it.
 */
export function languageOptions(savedLanguage: string | null | undefined) {
  return LANGUAGES.filter(l => l.value === 'en' || l.value === savedLanguage)
}

export const initialsOf = (name: string) =>
  name.trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole days between `iso` and `now`, never negative. */
export function daysSince(iso: string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS))
}

/**
 * The "last changed" line for the password. `undefined` means the date could
 * not be loaded: say so rather than claim it was never changed.
 */
export function passwordAgeText(changedAt: string | null | undefined, now: Date = new Date()): string {
  if (changedAt === undefined) return 'Last change date not available'
  if (changedAt === null) return 'Never changed since account creation'
  const days = daysSince(changedAt, now)
  if (days === 0) return 'Changed today'
  return `Last changed ${days} day${days === 1 ? '' : 's'} ago`
}

/** "Jan 2026": the month the account was created, in Sri Lanka time. */
export function memberSince(createdAt: string): string {
  return formatOrgDate(createdAt, { month: 'short', year: 'numeric' }, 'en-US')
}

export type Delegation = {
  starts_at: string
  ends_at: string
  ended_early_at: string | null
  ended_reason: string | null
  delegate_name: string | null
  delegate_role: string | null
}

export function delegationStatus(d: Pick<Delegation, 'starts_at' | 'ends_at' | 'ended_early_at'>, now: Date = new Date()) {
  if (d.ended_early_at) return 'ended' as const
  if (new Date(d.starts_at) > now) return 'scheduled' as const
  if (new Date(d.ends_at) <= now) return 'expired' as const
  return 'active' as const
}

/** "20 Dec 2026" in Sri Lanka time, written as on Permissions > Delegations. */
export const coverDate = (iso: string) => formatOrgDate(iso, { dateStyle: 'medium' })

/** The cover in force now or, if there is none, the next one to start. */
function currentCover(delegations: Delegation[], now: Date): { status: 'active' | 'scheduled'; cover: Delegation } | null {
  const active = delegations.find(d => delegationStatus(d, now) === 'active')
  if (active) return { status: 'active', cover: active }
  const next = delegations
    .filter(d => delegationStatus(d, now) === 'scheduled')
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())[0]
  return next ? { status: 'scheduled', cover: next } : null
}

/**
 * What the "Cover while you're away" box says, from the user's own
 * delegations. An active cover wins over a scheduled one; the soonest
 * scheduled one is shown.
 */
export function coverSummary(delegations: Delegation[] | null, now: Date = new Date()): { state: 'error' | 'none' | 'active' | 'scheduled'; text: string } {
  if (delegations === null) return { state: 'error', text: 'We couldn’t load your cover details. Refresh the page to try again.' }
  const who = (d: Delegation) => d.delegate_name || 'Someone'
  const current = currentCover(delegations, now)
  if (current?.status === 'active') return { state: 'active', text: `${who(current.cover)} has your access until ${coverDate(current.cover.ends_at)}.` }
  if (current) return { state: 'scheduled', text: `${who(current.cover)} will have your access from ${coverDate(current.cover.starts_at)} to ${coverDate(current.cover.ends_at)}.` }
  return { state: 'none', text: 'No cover is set up. If you’ll be away, you can give someone your access for a set time.' }
}

export type CoverCard = { state: 'error' | 'none' | 'active' | 'scheduled'; value: string; note: string; action: string }

/** The "Cover while away" card: the same cover as coverSummary, in card form. */
export function coverCard(delegations: Delegation[] | null, now: Date = new Date()): CoverCard {
  if (delegations === null) return { state: 'error', value: '–', note: 'We couldn’t load your cover. Refresh the page to try again.', action: 'Open delegations' }
  const current = currentCover(delegations, now)
  if (!current) return { state: 'none', value: 'Not set', note: 'No active cover', action: 'Set up cover' }
  const { status, cover } = current
  const who = cover.delegate_name || 'Someone'
  return status === 'active'
    ? { state: 'active', value: 'Active', note: `${who}, until ${coverDate(cover.ends_at)}`, action: 'Manage cover' }
    : { state: 'scheduled', value: 'Scheduled', note: `${who}, ${coverDate(cover.starts_at)} – ${coverDate(cover.ends_at)}`, action: 'Manage cover' }
}

// ── Cover history (HMM-475) ─────────────────────────────────────────────────

export type CoverTone = 'ok' | 'info' | 'none'

export type CoverRow = {
  key: string
  name: string
  role: string | null
  from: string
  until: string
  status: { label: string; tone: CoverTone }
  /** Only when it stopped before its end date: the day it really ended. */
  endedOn: string | null
}

/** Same words and colours as Permissions > Delegations (a test compares them). */
function coverStatus(d: Delegation, now: Date): CoverRow['status'] {
  switch (delegationStatus(d, now)) {
    case 'active': return { label: 'Active', tone: 'ok' }
    case 'scheduled': return { label: 'Scheduled', tone: 'info' }
    case 'expired': return { label: 'Expired', tone: 'none' }
    case 'ended': return { label: d.ended_reason === 'delegator_deactivated' ? 'Ended (delegator deactivated)' : 'Ended early', tone: 'none' }
  }
}

/** The user's own cover, newest start first. */
export function coverHistory(delegations: Delegation[], now: Date = new Date()): CoverRow[] {
  return [...delegations]
    .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime())
    .map((d, i) => ({
      key: `${d.starts_at}-${i}`,
      name: d.delegate_name || 'A removed user',
      role: d.delegate_role ? ROLE_LABELS[d.delegate_role] ?? d.delegate_role : null,
      from: coverDate(d.starts_at),
      until: coverDate(d.ends_at),
      status: coverStatus(d, now),
      endedOn: d.ended_early_at ? coverDate(d.ended_early_at) : null,
    }))
}

// ── Network figures (HMM-475) ───────────────────────────────────────────────

export type NetworkFigures = {
  clubs: { total: string; gauge: string; pct: number; note: string }
  certification: {
    value: string
    note: string
    /** Read out instead of the bar. */
    barLabel: string
    /** Percent widths that add up to 100; empty with nobody to count. */
    bar: { key: 'valid' | 'expiring' | 'expired' | 'none'; pct: number }[]
  }
}

const num = (v: number) => v.toLocaleString('en-US')

/**
 * Wording for the first two cards. The numbers are the Dashboard's own
 * (lib/dashboard-kpis.ts), so the two pages can't disagree.
 */
export function networkFigures({ clubs, health }: Pick<DashboardKpis, 'clubs' | 'health'>): NetworkFigures {
  const share = (v: number) => (v / health.total) * 100
  return {
    clubs: {
      total: num(clubs.total),
      gauge: `${num(clubs.active)} / ${num(clubs.total)}`,
      pct: clubs.total ? (clubs.active / clubs.total) * 100 : 0,
      note: `${num(clubs.active)} active, ${num(clubs.paused)} inactive`,
    },
    certification: health.total === 0
      ? { value: '–', note: 'No Gatekeeper figures to show', barLabel: 'No Gatekeeper figures to show', bar: [] }
      : {
          value: `${health.certifiedPct}%`,
          note: `${num(health.valid + health.expiringSoon)} of ${num(health.total)} Gatekeepers certified · ${num(health.expiringSoon)}\u00a0expiring\u00a0soon`,
          barLabel: `Gatekeepers: ${num(health.valid)} certified, ${num(health.expiringSoon)} certified but expiring soon, ${num(health.expired)} expired, ${num(health.none)} not certified`,
          bar: [
            { key: 'valid', pct: share(health.valid) },
            { key: 'expiring', pct: share(health.expiringSoon) },
            { key: 'expired', pct: share(health.expired) },
            { key: 'none', pct: share(health.none) },
          ],
        },
  }
}

export type ProfileDraft = {
  full_name: string
  title: string
  phone: string
  office_location: string
  preferred_language: string
}

/** True when any field differs from what is saved (spaces at the ends don't count). */
export function isDirty(saved: ProfileDraft, draft: ProfileDraft): boolean {
  return (Object.keys(saved) as (keyof ProfileDraft)[]).some(k => (draft[k] ?? '').trim() !== (saved[k] ?? '').trim())
}

/**
 * The strength meter's tier, from how many of the five rules pass. Same
 * honest tiers as before (no marketing words); the server still decides.
 */
export function passwordStrength(passed: number): { label: string; segments: number } {
  if (passed <= 1) return { label: 'Weak', segments: 1 }
  if (passed <= 2) return { label: 'Fair', segments: 2 }
  if (passed <= 4) return { label: 'Good', segments: 3 }
  return { label: 'Strong', segments: 4 }
}
