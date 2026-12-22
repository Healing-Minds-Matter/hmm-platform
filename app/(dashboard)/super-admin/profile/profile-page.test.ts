// HMM-349: redesigned Super Admin Profile page. Helpers are tested directly;
// the page decisions (live access list, no Account ID, 12-character rule,
// focus rings, 16px boxes) are guarded by reading the source.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PASSWORD_MIN_LENGTH } from '@/lib/password-validation'
import {
  coverSummary, daysSince, delegationStatus, initialsOf, isDirty, languageOptions, memberSince, passwordAgeText, passwordStrength,
  type Delegation, type ProfileDraft,
} from './profile-model'

const DIR = 'app/(dashboard)/super-admin/profile'
const read = (f: string) => readFileSync(join(DIR, f), 'utf8')
const NOW = new Date('2026-12-08T06:00:00Z')

describe('profile helpers', () => {
  it('makes initials from a made-up name', () => {
    expect(initialsOf('Test Person')).toBe('TP')
    expect(initialsOf('  Ann-Marie  Zed Example ')).toBe('AM')
  })

  it('counts whole days and never goes negative', () => {
    expect(daysSince('2026-12-01T06:00:00Z', NOW)).toBe(7)
    expect(daysSince('2026-12-09T06:00:00Z', NOW)).toBe(0)
  })

  it('describes the password age honestly', () => {
    expect(passwordAgeText('2026-12-08T01:00:00Z', NOW)).toBe('Changed today')
    expect(passwordAgeText('2026-12-07T05:00:00Z', NOW)).toBe('Last changed 1 day ago')
    expect(passwordAgeText('2026-10-23T06:00:00Z', NOW)).toBe('Last changed 46 days ago')
    expect(passwordAgeText(null, NOW)).toBe('Never changed since account creation')
    // A failed lookup must not claim "never changed".
    expect(passwordAgeText(undefined, NOW)).toBe('Last change date not available')
  })

  it('shows the month the account was created', () => {
    expect(memberSince('2026-01-12T04:00:00Z')).toBe('Jan 2026')
  })

  it('marks a profile as changed only when a value really differs', () => {
    const saved: ProfileDraft = { full_name: 'Test Person', title: '', phone: '', office_location: '', preferred_language: 'en' }
    expect(isDirty(saved, { ...saved })).toBe(false)
    expect(isDirty(saved, { ...saved, full_name: 'Test Person  ' })).toBe(false)
    expect(isDirty(saved, { ...saved, title: 'Director' })).toBe(true)
    expect(isDirty(saved, { ...saved, preferred_language: 'ta' })).toBe(true)
  })

  it('keeps the old strength tiers', () => {
    expect([0, 1, 2, 3, 4, 5].map(n => passwordStrength(n).label)).toEqual(['Weak', 'Weak', 'Fair', 'Good', 'Good', 'Strong'])
  })
})

describe('cover while away', () => {
  const d = (o: Partial<Delegation>): Delegation => ({ starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-20T00:00:00Z', ended_early_at: null, ended_reason: null, delegate_name: 'Test Delegate', delegate_role: 'champion', ...o })

  it('works out each delegation status', () => {
    expect(delegationStatus(d({}), NOW)).toBe('active')
    expect(delegationStatus(d({ starts_at: '2026-12-10T00:00:00Z' }), NOW)).toBe('scheduled')
    expect(delegationStatus(d({ ends_at: '2026-12-02T00:00:00Z' }), NOW)).toBe('expired')
    expect(delegationStatus(d({ ended_early_at: '2026-12-05T00:00:00Z' }), NOW)).toBe('ended')
  })

  it('says who has your access now, or next', () => {
    expect(coverSummary([d({})], NOW)).toEqual({ state: 'active', text: 'Test Delegate has your access until 20 Dec 2026.' })
    const later = [
      d({ starts_at: '2026-12-28T00:00:00Z', ends_at: '2027-01-05T00:00:00Z', delegate_name: 'Second' }),
      d({ starts_at: '2026-12-15T00:00:00Z', ends_at: '2026-12-18T00:00:00Z', delegate_name: 'First' }),
    ]
    expect(coverSummary(later, NOW).text).toBe('First will have your access from 15 Dec 2026 to 18 Dec 2026.')
  })

  it('says when there is no cover, and when it could not be loaded', () => {
    expect(coverSummary([d({ ended_early_at: '2026-12-05T00:00:00Z' })], NOW).state).toBe('none')
    expect(coverSummary([], NOW).text).toContain('No cover is set up')
    expect(coverSummary(null, NOW).state).toBe('error')
  })
})

describe('page decisions (HMM-349)', () => {
  const screen = read('profile-screen.tsx')
  const loader = read('load-profile.ts')

  it('keeps the role check on the server', () => {
    expect(loader).toMatch(/^import 'server-only'/)
    expect(loader).toContain("profile.role !== 'super_admin'")
  })

  it('shows the live access list, not fixed text', () => {
    expect(loader).toContain("rpc('my_access_list')")
    expect(screen).toContain('<AccessList groups={access} />')
    expect(screen).not.toMatch(/Publish and archive learning resources|Send urgent announcements to everyone/)
  })

  it('leaves out the Account ID and the language switcher', () => {
    expect(screen).not.toMatch(/Account ID|user\.id\.slice/)
    expect(screen).not.toMatch(/App language/)
  })

  it('sends "Set up cover" to Permissions > Delegations', () => {
    expect(screen).toContain('href="/super-admin/permissions/delegations"')
  })

  it('uses the real 12-character rule in the password sheet', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(12)
    const sheet = read('change-password-sheet.tsx')
    expect(sheet).toContain('At least ${PASSWORD_MIN_LENGTH} characters')
    expect(sheet).not.toMatch(/At least 8 characters/)
    expect(sheet).toContain('changePasswordAction')
  })

  it('keeps the email change action and its pending warning', () => {
    const sheet = read('change-email-sheet.tsx')
    expect(sheet).toContain('requestEmailChangeAction')
    expect(sheet).toContain('Sending new links will cancel it')
  })

  it('renders the sheet email and password boxes at 16px (no iPhone zoom)', () => {
    expect(read('password-box.tsx')).toMatch(/className=\{`\$\{BOX\}[^`]*text-\[16px\]/)
    expect(read('change-email-sheet.tsx')).toMatch(/id="newEmail"[\s\S]*?className=\{`\$\{BOX\} text-\[16px\]`\}/)
  })

  it('QA 8 Dec fixes: busy cue on sheet links, no autofill of the new email, tab strip does not scroll up/down', () => {
    expect(screen.match(/<SheetLink href="\/super-admin\/profile\/change-(password|email)"/g)).toHaveLength(3)
    expect(read('sheet-link.tsx')).toContain("'Opening…'")
    expect(read('change-email-sheet.tsx')).toMatch(/id="newEmail"[\s\S]*?autoComplete="off"/)
    expect(read('profile-details-card.tsx')).toContain('[&_[role=tablist]]:overflow-y-hidden')
  })
})

// HMM-503: Phase 1 is English only.
describe('preferred language (Phase 1, English only)', () => {
  const values = (saved: string | null | undefined) => languageOptions(saved).map(l => l.value)

  it('offers only English', () => {
    expect(values('en')).toEqual(['en'])
    expect(values(null)).toEqual(['en'])
    expect(values(undefined)).toEqual(['en'])
    expect(values('')).toEqual(['en'])
  })

  it('still shows a saved Sinhala or Tamil choice, after English', () => {
    expect(values('si')).toEqual(['en', 'si'])
    expect(values('ta')).toEqual(['en', 'ta'])
  })

  it('the Details tab builds its chips from languageOptions, not the full list', () => {
    const card = read('profile-details-card.tsx')
    expect(card).toContain('languageOptions(saved.preferred_language).map(')
    expect(card).not.toMatch(/\bLANGUAGES\.map\(/)
  })
})
