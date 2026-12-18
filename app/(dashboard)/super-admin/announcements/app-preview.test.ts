import { describe, expect, it } from 'vitest'
import {
  TITLE_GUIDE, appExcerpt, appFeed, appReadingMinutes, appSender, appTimeAgo, comingUp, goLiveText, titleCount,
} from './app-preview'
import type { AnnouncementRow } from './announcement-list'

const NOW = new Date('2026-12-16T06:00:00Z') // 11:30 am in Sri Lanka

function row(id: string, over: Partial<AnnouncementRow> = {}): AnnouncementRow {
  return {
    id, title: `Title ${id}`, body: 'Body', publish_date: '2026-12-01T00:00:00Z', expiry_date: null,
    priority: 'standard', audience: 'all', status: 'published', is_pinned: false,
    is_all_clubs: false, club_names: [], recipient_count: 0, ...over,
  }
}
const day = (d: number) => `2026-12-${String(d).padStart(2, '0')}T00:00:00Z`
const ids = (rows: AnnouncementRow[]) => rows.map(a => a.id)

describe('appFeed (same rules as the app)', () => {
  it('newest first; the 3 newest pinned in the deck, a 4th pinned goes in the list', () => {
    const f = appFeed([
      row('p1', { is_pinned: true, publish_date: day(1) }), row('p4', { is_pinned: true, publish_date: day(4) }),
      row('n5', { publish_date: day(5) }), row('p3', { is_pinned: true, publish_date: day(3) }),
      row('p2', { is_pinned: true, publish_date: day(2) }), row('n0', { publish_date: '2026-11-01T00:00:00Z' }),
    ], NOW)
    expect(ids(f.deck)).toEqual(['p4', 'p3', 'p2'])
    expect(ids(f.list)).toEqual(['n5', 'p1', 'n0'])
  })
  it('urgent is not moved to the top', () => {
    const rows = [row('u', { priority: 'urgent', publish_date: day(1) }), row('s', { publish_date: day(2) })]
    expect(ids(appFeed(rows, NOW).list)).toEqual(['s', 'u'])
  })
  it('leaves out drafts, scheduled, expired, Champions only and chosen clubs; keeps all clubs', () => {
    expect(ids(appFeed([
      row('draft', { status: 'draft' }), row('sched', { publish_date: day(20) }), row('exp', { expiry_date: day(10) }),
      row('champ', { audience: 'champions' }), row('club', { audience: 'specific_clubs', club_names: ['Kandy'] }),
      row('allclubs', { audience: 'specific_clubs', is_all_clubs: true }), row('gk', { audience: 'gatekeepers' }),
    ], NOW).list)).toEqual(['allclubs', 'gk'])
  })
})

describe('app texts', () => {
  it('excerpt removes the same marks as the app and joins lines', () => {
    expect(appExcerpt('**Bold** and _italic_\n\n- one\n- two\r\n1. three')).toBe('Bold and italic one two 1. three')
    expect(appExcerpt('[site](https://x.test)')).toBe('[site](https://x.test)')
  })
  it('time ago', () => {
    const ago = (min: number) => appTimeAgo(new Date(NOW.getTime() - min * 60_000).toISOString(), NOW)
    expect([ago(-5), ago(0.5), ago(1), ago(59), ago(60), ago(23 * 60), ago(24 * 60), ago(50 * 60)])
      .toEqual(['Just now', 'Just now', '1m ago', '59m ago', '1h ago', '23h ago', '1d ago', '2d ago'])
  })
  it('reading time', () => {
    expect([appReadingMinutes('  '), appReadingMinutes('hi'), appReadingMinutes('w '.repeat(500))]).toEqual([null, 1, 3])
  })
  it('sender is left out for chosen clubs', () => {
    expect(appSender(row('a'))).toBe('SUPER ADMIN')
    expect(appSender(row('a', { audience: 'specific_clubs', is_all_clubs: true }))).toBe('SUPER ADMIN')
    expect(appSender(row('a', { audience: 'specific_clubs' }))).toBeNull()
  })
})

describe('titleCount', () => {
  it('counts what is saved (trimmed), with an emoji as one', () => {
    expect(titleCount('')).toEqual({ text: '0 characters', long: false })
    expect(titleCount(' a ')).toEqual({ text: '1 character', long: false })
    expect(titleCount('Hi 👋').text).toBe('4 characters')
  })
  it('hints only above the guide', () => {
    expect(titleCount('x'.repeat(TITLE_GUIDE)).long).toBe(false)
    expect(titleCount('x'.repeat(TITLE_GUIDE + 1)).long).toBe(true)
  })
})

describe('goLiveText (Sri Lanka time)', () => {
  const base = { mode: 'later' as const, publishDate: '', publishTime: '', hasExpiry: false, expiryDate: '', expiryTime: '' }
  // Some ICU versions put a narrow no-break space before am/pm.
  const text = (o: Partial<Parameters<typeof goLiveText>[0]>) => goLiveText({ ...base, ...o }, NOW).replace(/ | /g, ' ')

  it('right away', () => {
    expect(text({ mode: 'now' })).toBe('Goes live as soon as you publish, with no end date.')
    expect(text({ mode: 'now', hasExpiry: true, expiryDate: '2026-12-20' }))
      .toBe('Goes live as soon as you publish, and stops showing on 20 Dec 2026, 11:59 pm (Sri Lanka time).')
    expect(text({ mode: 'now', hasExpiry: true }))
      .toBe('Goes live as soon as you publish. Choose an expiry date to see when it stops showing.')
  })
  it('on a date: the typed Sri Lanka time, or the start of the day', () => {
    expect(text({ publishDate: '2026-12-20', publishTime: '09:05' })).toBe('Goes live on 20 Dec 2026, 9:05 am, with no end date (Sri Lanka time).')
    expect(text({ publishDate: '2026-12-20' })).toBe('Goes live on 20 Dec 2026, 12:00 am, with no end date (Sri Lanka time).')
    expect(text({ publishDate: '2026-12-20', publishTime: '09:00', hasExpiry: true, expiryDate: '2026-12-21', expiryTime: '17:00' }))
      .toBe('Goes live on 20 Dec 2026, 9:00 am, and stops showing on 21 Dec 2026, 5:00 pm (Sri Lanka time).')
  })
  it('asks for what is missing, and never promises a time the server refuses', () => {
    expect(text({})).toBe('Choose a date to see when it goes live.')
    expect(text({ publishDate: '2026-12-16' })).toBe('Choose a time to see when it goes live.')
    expect(text({ publishDate: '2026-12-16', publishTime: '11:00' })).toMatch(/later than now/)
    expect(text({ publishDate: '2026-12-20', hasExpiry: true, expiryDate: '2026-12-19' })).toMatch(/must be after/)
  })
  it('editing: already live, a past draft, and already ended', () => {
    const stored = { publishDate: '2026-12-08', publishTime: '09:00', existingPublishIso: '2026-12-08T03:30:12Z' }
    expect(text({ ...stored, published: true })).toBe('Live since 8 Dec 2026, 9:00 am, with no end date (Sri Lanka time).')
    expect(text({ ...stored, published: false })).toBe('Goes live as soon as you publish, with no end date.')
    expect(text({ ...stored, published: true, hasExpiry: true, expiryDate: '2026-12-10' }))
      .toBe('Won’t show: its end date, 10 Dec 2026, 11:59 pm (Sri Lanka time), has passed.')
  })
})

describe('comingUp', () => {
  it('only scheduled ones, soonest first, whatever their priority', () => {
    expect(ids(comingUp([
      row('late', { publish_date: day(30) }), row('live'), row('soon', { publish_date: day(17) }),
      row('draft', { status: 'draft', publish_date: day(18) }), row('mid', { publish_date: day(20), priority: 'urgent' }),
    ], NOW))).toEqual(['soon', 'mid', 'late'])
  })
})
