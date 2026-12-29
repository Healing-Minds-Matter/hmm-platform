import { describe, expect, it } from 'vitest'
import { byHolder, type CurrentCert } from '@/lib/cert-summary'
import { dashboardKpis, lastMonths, percent, type KpiInput } from '@/lib/dashboard-kpis'

const cert = (holder_id: string, status: CurrentCert['status'], achieved_on = '2026-01-10', type_id = 'type-a'): CurrentCert => ({
  id: `${holder_id}-${type_id}`,
  holder_id,
  type_id,
  status,
  achieved_on,
  expires_on: null,
})

const base: KpiInput = {
  today: '2026-11-29',
  clubs: [
    { id: 'c1', is_active: true },
    { id: 'c2', is_active: true },
    { id: 'c3', is_active: false },
  ],
  gatekeeperIds: ['g1', 'g2', 'g3', 'g4', 'g5'],
  champions: [
    { id: 'h1', createdMonth: '2026-11' },
    { id: 'h2', createdMonth: '2026-11' },
    { id: 'h3', createdMonth: '2026-09' },
    { id: 'h4', createdMonth: '2025-12' }, // older than the 7 months shown
  ],
  certsByHolder: byHolder([
    cert('g1', 'valid'),
    cert('g2', 'expiring_soon'),
    cert('g3', 'expired'),
    // g4 has a valid certificate of one type and an expired one of another: certified.
    cert('g4', 'expired', '2025-01-01', 'type-a'),
    cert('g4', 'valid', '2026-11-03', 'type-b'),
    // g5 has none.
  ]),
}

describe('lastMonths', () => {
  it('lists the months ending with this one, oldest first, across a year end', () => {
    expect(lastMonths('2026-02-15', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
  })
})

describe('percent', () => {
  it('rounds to one decimal place and is null with nobody to count', () => {
    expect(percent(342, 400)).toBe(85.5)
    expect(percent(1, 3)).toBe(33.3)
    expect(percent(0, 0)).toBeNull()
  })
})

describe('dashboardKpis', () => {
  const k = dashboardKpis(base)

  it('counts active, total and paused clubs', () => {
    expect(k.clubs).toEqual({ active: 2, total: 3, paused: 1 })
  })

  it('splits Gatekeepers by overall certification status, adding up to the total', () => {
    expect(k.health).toEqual({ valid: 2, expiringSoon: 1, expired: 1, none: 1, total: 5, certifiedPct: 60 })
    expect(k.health.valid + k.health.expiringSoon + k.health.expired + k.health.none).toBe(k.health.total)
  })

  it('counts expiring-soon Gatekeepers as still certified', () => {
    expect(k.gatekeepers.certified).toBe(3)
    expect(k.gatekeepers.total).toBe(5)
  })

  it('counts newly certified only when every current certificate is from this month', () => {
    // g4 got type-b this month, but its type-a certificate is older and expired, so it
    // isn't a current one; only current (valid / expiring) certificates count.
    expect(k.gatekeepers.newlyCertifiedThisMonth).toBe(1)
  })

  it('counts Champions, new this month, and new per month for the last 7 months', () => {
    expect(k.champions.active).toBe(4)
    expect(k.champions.newThisMonth).toBe(2)
    expect(k.champions.perMonth).toEqual([
      { month: '2026-05', count: 0 },
      { month: '2026-06', count: 0 },
      { month: '2026-07', count: 0 },
      { month: '2026-08', count: 0 },
      { month: '2026-09', count: 1 },
      { month: '2026-10', count: 0 },
      { month: '2026-11', count: 2 },
    ])
  })

  it('has no percentage when there are no Gatekeepers', () => {
    expect(dashboardKpis({ ...base, gatekeeperIds: [] }).health.certifiedPct).toBeNull()
  })
})
