import { describe, expect, it } from 'vitest'
import { toCsv } from '@/lib/csv'
import { certificationsCell, championsCsvRows, cleanExportFilters, clubsCsvRows, exportFileName, gatekeepersCsvRows, isExportList } from '@/lib/list-export'

// HMM-164: the list downloads' columns and filters. Made-up data only.

describe('cleanExportFilters', () => {
  it('keeps only the list’s own filters, trimmed, as text', () => {
    expect(cleanExportFilters('clubs', { q: ' kandy ', status: 'active', district: 'Kandy', sort: 'name', club: 'x', cert: 'y' }))
      .toEqual({ q: 'kandy', status: 'active', district: 'Kandy', sort: 'name' })
    expect(cleanExportFilters('gatekeepers', { champion: 'ch-1', cstatus: 'expired', page: '3' })).toEqual({ champion: 'ch-1', cstatus: 'expired' })
  })

  it('drops empty values, non-text values and anything that is not an object', () => {
    expect(cleanExportFilters('champions', { q: '   ', club: 7, status: ['active'], cert: null })).toEqual({})
    expect(cleanExportFilters('champions', 'q=x')).toEqual({})
    expect(cleanExportFilters('champions', null)).toEqual({})
  })

  it('caps very long text', () => {
    expect(cleanExportFilters('clubs', { q: 'a'.repeat(1000) }).q).toHaveLength(200)
  })
})

it('isExportList accepts only the three lists', () => {
  expect(['clubs', 'champions', 'gatekeepers'].every(isExportList)).toBe(true)
  expect(isExportList('profiles')).toBe(false)
  expect(isExportList(undefined)).toBe(false)
})

it('exportFileName', () => {
  expect(exportFileName('gatekeepers', '2026-12-08')).toBe('gatekeepers-export-2026-12-08.csv')
})

describe('certificationsCell', () => {
  const names = new Map([['a', 'Safeguarding'], ['b', 'First Aid']])
  it('lists each current certificate by type name, with its status and date', () => {
    expect(certificationsCell([
      { id: '1', holder_id: 'p', type_id: 'a', status: 'expired', achieved_on: '2020-01-01', expires_on: '2026-01-01' },
      { id: '2', holder_id: 'p', type_id: 'b', status: 'valid', achieved_on: '2026-01-01', expires_on: null },
    ], names, '2026-12-08')).toBe('First Aid (Valid; Lifetime); Safeguarding (Expired; Expired 1 Jan 2026)')
  })
  it('is empty for someone with none', () => {
    expect(certificationsCell([], names, '2026-12-08')).toBe('')
  })
})

it('Gatekeepers rows go through the formula-safe writer (Sc04)', () => {
  const text = toCsv(gatekeepersCsvRows([{
    full_name: '+cmd', email: 'a@example.test', phone: '+94770000001', gatekeeper_code: '=GK', club_name: '@Club', club_code: '-C',
    champions: '', is_active: false, cert_status: 'inactive', certifications: '',
  }]))
  expect(text.split('\r\n')[1]).toBe("'+cmd,a@example.test,'+94770000001,'=GK,'@Club,'-C,,Inactive,Inactive,")
})

it('Clubs and Champions rows go through the formula-safe writer (Sc04)', () => {
  expect(toCsv(clubsCsvRows([{
    name: '=1+1', club_code: '+C1', location: '@Kandy', district: '+Central', is_active: false, gatekeepers: 0, champions: '-A', certified_pct: null,
  }])).split('\r\n')[1]).toBe("'=1+1,'+C1,'@Kandy,'+Central,Paused,0,'-A,")
  expect(toCsv(championsCsvRows([{
    full_name: '=HYPERLINK("http://evil.example")', email: 'a@example.test', phone: '+94770000001',
    title: '@admin', club_name: '-Club', gatekeepers: 3, is_active: true,
  }])).split('\r\n')[1]).toBe(`"'=HYPERLINK(""http://evil.example"")",a@example.test,'+94770000001,'@admin,'-Club,3,Active`)
})
