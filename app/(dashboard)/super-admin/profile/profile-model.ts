// Plain helpers for the redesigned Super Admin Profile page (HMM-349). No
// React, no Supabase: the page and its tests share them.

import { formatOrgDate } from '@/lib/org-date'

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  champion: 'Champion',
  gatekeeper: 'Gatekeeper',
}

/** The stored preferred_language values, in the order the form shows them. */
export const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'si', label: 'Sinhala' },
  { value: 'ta', label: 'Tamil' },
] as const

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
  delegate_name: string | null
}

export function delegationStatus(d: Pick<Delegation, 'starts_at' | 'ends_at' | 'ended_early_at'>, now: Date = new Date()) {
  if (d.ended_early_at) return 'ended' as const
  if (new Date(d.starts_at) > now) return 'scheduled' as const
  if (new Date(d.ends_at) <= now) return 'expired' as const
  return 'active' as const
}

const shortDate = (iso: string) => formatOrgDate(iso, { month: 'short', day: 'numeric', year: 'numeric' }, 'en-US')

/**
 * What the "Cover while you're away" box says, from the user's own
 * delegations. An active cover wins over a scheduled one; the soonest
 * scheduled one is shown.
 */
export function coverSummary(delegations: Delegation[] | null, now: Date = new Date()): { state: 'error' | 'none' | 'active' | 'scheduled'; text: string } {
  if (delegations === null) return { state: 'error', text: 'We couldn’t load your cover details. Refresh the page to try again.' }
  const who = (d: Delegation) => d.delegate_name || 'Someone'
  const active = delegations.find(d => delegationStatus(d, now) === 'active')
  if (active) return { state: 'active', text: `${who(active)} has your access until ${shortDate(active.ends_at)}.` }
  const next = delegations
    .filter(d => delegationStatus(d, now) === 'scheduled')
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]
  if (next) return { state: 'scheduled', text: `${who(next)} will have your access from ${shortDate(next.starts_at)} to ${shortDate(next.ends_at)}.` }
  return { state: 'none', text: 'No cover is set up. If you’ll be away, you can give someone your access for a set time.' }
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
