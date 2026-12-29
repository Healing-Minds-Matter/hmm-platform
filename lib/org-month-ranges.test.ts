import { describe, expect, it } from 'vitest'
import { orgMonthNumber, orgMonthRanges, orgMonthStart } from '@/lib/org-date'

// HMM-173: "This month" and the 6-month trend use Sri Lanka months.
describe('orgMonthRanges', () => {
  it('starts this month at 00:00 Sri Lanka time on the 1st', () => {
    // 1 Jan 2027, 01:00 in Sri Lanka = 31 Dec 2026, 19:30 UTC.
    const months = orgMonthRanges(6, new Date('2026-12-31T19:30:00Z'))
    expect(months.at(-1)).toEqual({ month: '2027-01', label: 'Jan', startIso: '2026-12-31T18:30:00.000Z', endIso: '2027-01-31T18:30:00.000Z' })
  })

  it('gives the last 6 months oldest first, across a year end', () => {
    const months = orgMonthRanges(6, new Date('2026-12-31T19:30:00Z'))
    expect(months.map(m => m.month)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'])
    expect(months.map(m => m.label)).toEqual(['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan'])
    // Each month ends where the next begins.
    months.slice(1).forEach((m, i) => expect(m.startIso).toBe(months[i].endIso))
  })

  it('late on the last evening of a month is still that month', () => {
    // 31 Dec 2026, 23:00 in Sri Lanka = 17:30 UTC.
    expect(orgMonthRanges(1, new Date('2026-12-31T17:30:00Z'))[0].month).toBe('2026-12')
  })
})

describe('orgMonthStart / orgMonthNumber', () => {
  // 1 Jan 2027, 01:00 in Sri Lanka: still December on a UTC server.
  const now = new Date('2026-12-31T19:30:00Z')

  it('is the 1st at 00:00 Sri Lanka time, counting from the Sri Lanka month', () => {
    expect(orgMonthStart(0, now).toISOString()).toBe('2026-12-31T18:30:00.000Z')
    expect(orgMonthStart(-1, now).toISOString()).toBe('2026-11-30T18:30:00.000Z')
    expect(orgMonthStart(-3, now).toISOString()).toBe('2026-09-30T18:30:00.000Z')
  })

  it('knows the Sri Lanka month number', () => {
    expect(orgMonthNumber(now)).toBe(1)
    expect(orgMonthNumber(new Date('2026-12-31T17:30:00Z'))).toBe(12)
  })
})
