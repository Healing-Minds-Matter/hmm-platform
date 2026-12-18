import { describe, expect, it } from 'vitest'
import {
  announcementTab, audienceShort, filterAnnouncements, listHref, parseListParams, sortAnnouncements,
  tabCounts, timeElapsedPct, type AnnouncementRow,
} from './announcement-list'

const NOW = new Date('2026-12-08T06:00:00Z')

function row(id: string, over: Partial<AnnouncementRow> = {}): AnnouncementRow {
  return {
    id, title: `Title ${id}`, body: 'Body', publish_date: '2026-12-01T00:00:00Z', expiry_date: null,
    priority: 'standard', audience: 'all', status: 'published', is_pinned: false,
    is_all_clubs: false, club_names: [], recipient_count: 0, ...over,
  }
}

const ROWS = [
  row('a', { publish_date: '2026-12-05T00:00:00Z' }),                                   // active
  row('b', { publish_date: '2026-11-01T00:00:00Z', priority: 'urgent' }),               // active, urgent, older
  row('c', { publish_date: '2026-12-20T00:00:00Z' }),                                   // scheduled
  row('d', { status: 'draft', publish_date: '2026-12-07T00:00:00Z', title: 'Newsletter' }), // draft
  row('e', { publish_date: '2026-10-01T00:00:00Z', expiry_date: '2026-10-31T18:29:00Z', audience: 'champions' }), // expired
  row('f', { publish_date: '2026-12-06T00:00:00Z', priority: 'urgent', audience: 'gatekeepers' }), // active, urgent, newer
]

describe('announcementTab', () => {
  it('folds draft/published with the dates', () => {
    expect(ROWS.map(a => announcementTab(a, NOW))).toEqual(['active', 'active', 'scheduled', 'drafts', 'expired', 'active'])
  })
  it('a draft stays a draft whatever its dates', () => {
    expect(announcementTab(row('x', { status: 'draft', expiry_date: '2020-01-01T00:00:00Z' }), NOW)).toBe('drafts')
  })
  it('expires exactly at its expiry moment', () => {
    expect(announcementTab(row('x', { expiry_date: NOW.toISOString() }), NOW)).toBe('expired')
    expect(announcementTab(row('x', { expiry_date: new Date(NOW.getTime() + 1000).toISOString() }), NOW)).toBe('active')
  })
})

describe('sortAnnouncements', () => {
  it('puts urgent first, then the newest publication date', () => {
    expect(sortAnnouncements(ROWS).map(a => a.id)).toEqual(['f', 'b', 'c', 'd', 'a', 'e'])
  })
  it('breaks ties by id so the order is stable', () => {
    const same = [row('z'), row('m'), row('q')]
    expect(sortAnnouncements(same).map(a => a.id)).toEqual(['m', 'q', 'z'])
  })
  it('does not change the list it was given', () => {
    const copy = [...ROWS]
    sortAnnouncements(ROWS)
    expect(ROWS).toEqual(copy)
  })
})

describe('filterAnnouncements', () => {
  const all = parseListParams({})
  it('All shows everything, in list order', () => {
    expect(filterAnnouncements(ROWS, all, NOW).map(a => a.id)).toEqual(['f', 'b', 'c', 'd', 'a', 'e'])
  })
  it.each([
    ['active', ['f', 'b', 'a']],
    ['scheduled', ['c']],
    ['drafts', ['d']],
    ['expired', ['e']],
  ] as const)('the %s tab shows only those', (status, ids) => {
    expect(filterAnnouncements(ROWS, { ...all, status }, NOW).map(a => a.id)).toEqual(ids)
  })
  it('combines search (title, any case), audience and tab', () => {
    expect(filterAnnouncements(ROWS, { ...all, q: 'newsLETTER' }, NOW).map(a => a.id)).toEqual(['d'])
    expect(filterAnnouncements(ROWS, { ...all, audience: 'gatekeepers' }, NOW).map(a => a.id)).toEqual(['f'])
    expect(filterAnnouncements(ROWS, { ...all, audience: 'champions', status: 'active' }, NOW)).toEqual([])
  })
})

describe('tabCounts', () => {
  it('counts every tab, including Expired', () => {
    expect(tabCounts(ROWS, NOW)).toEqual({ all: 6, active: 3, scheduled: 1, drafts: 1, expired: 1 })
  })
})

describe('parseListParams / listHref', () => {
  it('ignores unknown values', () => {
    expect(parseListParams({ q: '  walk ', audience: 'everyone', status: 'archived' })).toEqual({ q: 'walk', audience: '', status: 'all' })
  })
  it('accepts the Expired tab', () => {
    expect(parseListParams({ status: 'expired' }).status).toBe('expired')
  })
  it('builds the URL back', () => {
    expect(listHref({ q: 'walk', audience: 'champions', status: 'expired' }, 'id1'))
      .toBe('/super-admin/announcements?q=walk&audience=champions&status=expired&view=id1')
    expect(listHref(parseListParams({}))).toBe('/super-admin/announcements')
  })
})

describe('timeElapsedPct', () => {
  it('measures an active announcement with an expiry date', () => {
    const a = row('x', { publish_date: '2026-12-01T06:00:00Z', expiry_date: '2026-12-15T06:00:00Z' })
    expect(timeElapsedPct(a, NOW)).toBe(50)
  })
  it('shows a sliver for a brand-new one', () => {
    expect(timeElapsedPct(row('x', { publish_date: NOW.toISOString(), expiry_date: '2027-12-08T06:00:00Z' }), NOW)).toBe(3)
  })
  it('has no bar without an expiry date, or when not active', () => {
    expect(timeElapsedPct(row('x'), NOW)).toBeNull()
    expect(timeElapsedPct(ROWS[2], NOW)).toBeNull()
    expect(timeElapsedPct(ROWS[4], NOW)).toBeNull()
    expect(timeElapsedPct(row('x', { status: 'draft', expiry_date: '2027-01-01T00:00:00Z' }), NOW)).toBeNull()
  })
})

describe('audienceShort', () => {
  it('names who sees it', () => {
    expect(audienceShort(row('x'))).toBe('Everyone')
    expect(audienceShort(row('x', { audience: 'champions' }))).toBe('Champions only')
    expect(audienceShort(row('x', { audience: 'specific_clubs', is_all_clubs: true }))).toBe('All clubs')
    expect(audienceShort(row('x', { audience: 'specific_clubs', club_names: ['Kandy'] }))).toBe('Kandy')
    expect(audienceShort(row('x', { audience: 'specific_clubs', club_names: ['Galle', 'Kandy', 'Matara'] }))).toBe('Galle +2 more')
  })
})
