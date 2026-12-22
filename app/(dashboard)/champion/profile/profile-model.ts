// Plain helpers for the Champion My profile page (Champion redesign 15),
// copied from the Super Admin page (super-admin/profile/profile-model.ts)
// with the Champion page's live wording. No React, no Supabase: the page and
// its tests share them.

import { formatOrgDate } from '@/lib/org-date'
import type { CurrentCert } from '@/lib/cert-summary'

/** Every stored preferred_language value, with the Champion form's live labels. */
export const LANGUAGES = [
  { value: 'en', label: 'English (Primary)' },
  { value: 'si', label: 'Sinhala' },
  { value: 'ta', label: 'Tamil' },
] as const

/** The languages the form offers. */
export const OFFERED_LANGUAGES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'en', label: 'English (Primary)' },
  // Phase 1 is English only. Sinhala/Tamil are planned for later:
  // remove the comment marks below to offer them again (HMM-507).
  // { value: 'si', label: 'Sinhala' },
  // { value: 'ta', label: 'Tamil' },
]

/**
 * The options to show: those offered, plus the Champion's saved language if
 * it isn't offered, so a stored value never changes without them seeing it.
 */
export function languageOptions(savedLanguage: string | null | undefined) {
  if (!savedLanguage || OFFERED_LANGUAGES.some(l => l.value === savedLanguage)) return OFFERED_LANGUAGES
  const saved = LANGUAGES.find(l => l.value === savedLanguage)
  return saved ? [...OFFERED_LANGUAGES, saved] : OFFERED_LANGUAGES
}

export function languageLabel(value: string | null | undefined): string {
  return LANGUAGES.find(l => l.value === (value || 'en'))?.label ?? value ?? ''
}

/** The five editable fields, as the form holds them. */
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

export const initialsOf = (name: string) =>
  name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole days between `iso` and `now`, never negative. */
export function daysSince(iso: string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS))
}

/** The password line, in the live wording. */
export function passwordAgeText(changedAt: string | null, now: Date = new Date()): string {
  if (!changedAt) return 'Never changed since account creation'
  const days = daysSince(changedAt, now)
  if (days === 0) return 'Last changed today'
  return `Last changed ${days} day${days === 1 ? '' : 's'} ago`
}

/** "February 2026": the month the account was created, in Sri Lanka time. */
export function memberSince(createdAt: string): string {
  return formatOrgDate(createdAt, { month: 'long', year: 'numeric' }, 'en-US')
}

/** Same honest strength tiers as the live form; the server still decides. */
export function passwordStrength(passed: number): { label: string; segments: number } {
  if (passed <= 1) return { label: 'Weak', segments: 1 }
  if (passed <= 2) return { label: 'Fair', segments: 2 }
  if (passed <= 4) return { label: 'Good', segments: 3 }
  return { label: 'Strong', segments: 4 }
}

export type CertFigures = {
  total: number
  valid: number
  expiringSoon: number
  expired: number
  /** "2 valid, 1 expiring soon" (+ ", 1 expired" when there are any). */
  note: string
  /** Percent widths for the bar, adding up to 100; empty with none. */
  bar: { key: 'valid' | 'expiring' | 'expired'; pct: number }[]
}

/** The Certifications card, from the Champion's own current certificates. */
export function certFigures(certs: Pick<CurrentCert, 'status'>[]): CertFigures {
  const valid = certs.filter(c => c.status === 'valid').length
  const expiringSoon = certs.filter(c => c.status === 'expiring_soon').length
  const expired = certs.length - valid - expiringSoon
  const note = `${valid} valid, ${expiringSoon} expiring soon${expired ? `, ${expired} expired` : ''}`
  const share = (n: number) => (n / certs.length) * 100
  return {
    total: certs.length,
    valid,
    expiringSoon,
    expired,
    note,
    bar: certs.length
      ? [{ key: 'valid', pct: share(valid) }, { key: 'expiring', pct: share(expiringSoon) }, { key: 'expired', pct: share(expired) }]
      : [],
  }
}
