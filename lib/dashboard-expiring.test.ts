import { describe, expect, it } from 'vitest'
import { daysBetween, daysLeftText, expiringList, type Person } from '@/lib/dashboard-expiring'

describe('daysBetween', () => {
  it('counts whole calendar days, across a month and a year end', () => {
    expect(daysBetween('2026-11-29', '2026-11-29')).toBe(0)
    expect(daysBetween('2026-11-29', '2026-12-01')).toBe(2)
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  })
})

describe('daysLeftText', () => {
  it('reads naturally', () => {
    expect(daysLeftText(0)).toBe('Expires today')
    expect(daysLeftText(1)).toBe('1 day left')
    expect(daysLeftText(27)).toBe('27 days left')
  })
})

describe('expiringList', () => {
  const people: Person[] = [
    { id: 'g1', full_name: 'Tharushi Silva', role: 'gatekeeper', club_id: 'c1' },
    { id: 'g2', full_name: 'Arun Selvarajah', role: 'gatekeeper', club_id: 'c2' },
    { id: 'h1', full_name: 'Nadeesha Fernando', role: 'champion', club_id: 'c1' },
  ]
  const types = new Map([['t1', 'Mental Health First Aid'], ['t2', 'Youth MHFA']])
  const clubs = new Map([['c1', 'Kandy Chapter'], ['c2', 'Galle Chapter']])

  it('lists only the people given, soonest first, then by name', () => {
    const list = expiringList(
      [
        { holder_id: 'g1', type_id: 't1', expires_on: '2026-12-26' },
        { holder_id: 'gone', type_id: 't1', expires_on: '2026-12-01' }, // not an active person in an active club
        { holder_id: 'h1', type_id: 't2', expires_on: '2026-12-10' },
        { holder_id: 'g2', type_id: 't2', expires_on: '2026-12-10' },
      ],
      people, types, clubs, '2026-11-29',
    )
    expect(list.map(i => [i.name, i.daysLeft])).toEqual([
      ['Arun Selvarajah', 11],
      ['Nadeesha Fernando', 11],
      ['Tharushi Silva', 27],
    ])
    expect(list[0]).toMatchObject({ role: 'gatekeeper', typeName: 'Youth MHFA', clubName: 'Galle Chapter' })
  })
})
