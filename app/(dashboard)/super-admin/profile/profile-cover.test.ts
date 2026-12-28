// HMM-475: the Profile page's summary cards and Cover history. Made-up names only.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dashboardKpis } from '@/lib/dashboard-kpis'
import { orgDayEndIso, orgDayStartIso } from '@/lib/org-date'
import { DELEGATION_STATUS, delegationStatus as permissionsStatus } from '../permissions/permissions-view'
import { coverCard, coverDate, coverHistory, networkFigures, type Delegation } from './profile-model'

const read = (f: string) => readFileSync(join('app/(dashboard)/super-admin/profile', f), 'utf8')
const NOW = new Date('2026-12-16T06:00:00Z')

/** Cover for whole Sri Lanka days, stored as the Delegations form stores it. */
const cover = (from: string, until: string, o: Partial<Delegation> = {}): Delegation => ({
  starts_at: orgDayStartIso(from)!,
  ends_at: orgDayEndIso(until)!,
  ended_early_at: null,
  ended_reason: null,
  delegate_name: 'Test Delegate',
  delegate_role: 'champion',
  ...o,
})

const PAST = cover('2026-08-04', '2026-08-18', { delegate_name: 'Past Person' })
const ACTIVE = cover('2026-12-10', '2026-12-20', { delegate_name: 'Active Person' })
const NEXT = cover('2027-01-02', '2027-01-09', { delegate_name: 'Next Person', delegate_role: 'super_admin' })
const ENDED = cover('2026-10-01', '2026-10-31', { delegate_name: 'Ended Person', ended_early_at: '2026-10-11T20:00:00Z', ended_reason: 'manual' })

describe('cover dates', () => {
  it('shows the Sri Lanka day, not the UTC day', () => {
    // 00:00 in Sri Lanka is still the day before in UTC.
    expect(PAST.starts_at).toBe('2026-08-03T18:30:00.000Z')
    expect(coverDate(PAST.starts_at)).toBe('4 Aug 2026')
    expect(coverDate(PAST.ends_at)).toBe('18 Aug 2026')
  })
})

describe('cover history', () => {
  it('lists every cover, newest start first, whatever order it arrives in', () => {
    expect(coverHistory([PAST, NEXT, ENDED, ACTIVE], NOW).map(r => r.name))
      .toEqual(['Next Person', 'Active Person', 'Ended Person', 'Past Person'])
  })

  it('gives each row its period, role and status', () => {
    const [next, active, ended, past] = coverHistory([PAST, NEXT, ENDED, ACTIVE], NOW)
    expect(past).toMatchObject({ from: '4 Aug 2026', until: '18 Aug 2026', role: 'Champion', status: { label: 'Expired' }, endedOn: null })
    expect(active.status.label).toBe('Active')
    expect(next).toMatchObject({ role: 'Super Admin', status: { label: 'Scheduled' } })
    // Ended at 20:00 UTC on the 11th, which is the 12th in Sri Lanka.
    expect(ended).toMatchObject({ until: '31 Oct 2026', status: { label: 'Ended early' }, endedOn: '12 Oct 2026' })
  })

  it('is still active late on its last day, and expired once it is over', () => {
    expect(coverHistory([ACTIVE], new Date('2026-12-20T18:29:00Z'))[0].status.label).toBe('Active')
    expect(coverHistory([ACTIVE], new Date('2026-12-20T18:30:00Z'))[0].status.label).toBe('Expired')
  })

  it('uses the same status words and colours as Permissions > Delegations', () => {
    const deactivated = cover('2026-09-01', '2026-09-30', { ended_early_at: '2026-09-10T00:00:00Z', ended_reason: 'delegator_deactivated' })
    for (const d of [PAST, ACTIVE, NEXT, ENDED, deactivated]) {
      expect(coverHistory([d], NOW)[0].status).toEqual(DELEGATION_STATUS[permissionsStatus({ ...d, delegatorActive: true }, NOW)])
    }
  })

  it('copes with no cover and a missing name, and leaves its input alone', () => {
    expect(coverHistory([], NOW)).toEqual([])
    const unnamed = cover('2026-01-01', '2026-01-02', { delegate_name: null, delegate_role: null })
    expect(coverHistory([unnamed], NOW)[0]).toMatchObject({ name: 'A removed user', role: null })
    const input = [PAST, ACTIVE]
    coverHistory(input, NOW)
    expect(input).toEqual([PAST, ACTIVE])
  })
})

describe('cover while away card', () => {
  it('says Not set when nothing is active or coming up', () => {
    for (const list of [[], [PAST], [ENDED]]) {
      expect(coverCard(list, NOW)).toEqual({ state: 'none', value: 'Not set', note: 'No active cover', action: 'Set up cover' })
    }
  })

  it('shows active cover first, then the next one', () => {
    expect(coverCard([NEXT, ACTIVE], NOW)).toMatchObject({ value: 'Active', note: 'Active Person, until 20 Dec 2026', action: 'Manage cover' })
    expect(coverCard([NEXT, PAST], NOW)).toMatchObject({ value: 'Scheduled', note: 'Next Person, 2 Jan 2027 – 9 Jan 2027' })
  })

  it('does not claim "Not set" when the cover could not be loaded', () => {
    expect(coverCard(null, NOW)).toMatchObject({ state: 'error', value: '–' })
  })
})

describe('network figures', () => {
  const health = { valid: 46, expiringSoon: 9, expired: 21, none: 16, total: 92, certifiedPct: 59.8 }

  it('words the clubs and certification figures', () => {
    const f = networkFigures({ clubs: { active: 22, total: 37, paused: 15 }, health })
    expect(f.clubs).toMatchObject({ total: '37', gauge: '22 / 37', note: '22 active, 15 inactive' })
    expect(f.clubs.pct).toBeCloseTo(59.46, 2)
    expect(f.certification).toMatchObject({ value: '59.8%', note: '55 of 92 Gatekeepers certified · 9\u00a0expiring\u00a0soon' })
    expect(f.certification.bar.reduce((sum, b) => sum + b.pct, 0)).toBeCloseTo(100)
  })

  it('shows a dash, not 0% or NaN, with nobody to count', () => {
    const nobody = { valid: 0, expiringSoon: 0, expired: 0, none: 0, total: 0, certifiedPct: null }
    const f = networkFigures({ clubs: { active: 0, total: 1, paused: 1 }, health: nobody })
    expect(f.certification).toMatchObject({ value: '–', bar: [] })
    expect(f.clubs.pct).toBe(0)
  })

  it('takes the Dashboard figures as they are', () => {
    const kpis = dashboardKpis({
      today: '2026-12-16',
      clubs: [{ id: 'a', is_active: true }, { id: 'b', is_active: false }],
      gatekeeperIds: ['g1', 'g2'],
      champions: [],
      certsByHolder: new Map(),
    })
    const f = networkFigures(kpis)
    expect(f.certification.value).toBe(`${kpis.health.certifiedPct}%`)
    expect(f.clubs.total).toBe('2')
    expect(read('load-profile.ts')).toContain('loadDashboardKpis(')
  })
})

describe('page decisions (HMM-475)', () => {
  it('QA 16 Dec fix: the pinned name column stays narrow on phones', () => {
    expect(read('cover-history.tsx')).toContain('max-sm:w-[140px]')
  })

  it('QA 16 Dec fix: with two cards across, the third fills the row (Tailwind spells it @max-3xl)', () => {
    expect(read('profile-cards.tsx')).toContain('@lg:@max-3xl:col-span-2')
  })

  it('reads only the signed-in user’s own cover', () => {
    expect(read('load-profile.ts')).toMatch(/from\('role_delegations'\)[\s\S]*?\.eq\('delegator_id', user\.id\)/)
  })

  it('keeps both tabs on the page, so unsaved changes survive a tab switch', () => {
    const card = read('profile-details-card.tsx')
    expect(card).toContain("hidden={tab !== 'details'}")
    expect(card).toContain("hidden={tab !== 'cover'}")
  })
})
