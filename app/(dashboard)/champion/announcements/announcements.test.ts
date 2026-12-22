// @vitest-environment jsdom
// Champion Announcements (Champion redesign 12): what the database lets the
// Champion read, searched in the title and message; status and audience
// filters in the address with router.replace; the message panel; Pinned and
// Coming up from the loaded announcements only; create, edit and delete as before.
import { readFileSync, readdirSync } from 'node:fs'
import { createElement as h, type ReactElement } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  announcementTab, audienceText, comingUp, countsLine, filterAnnouncements, listHref, matchesSearch, parseListParams, pinnedNow,
  tabCounts, whenLine, type ChampionAnnouncement,
} from './announcement-list'

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn(), search: '' }))
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => '/champion/announcements',
  useSearchParams: () => new URLSearchParams(nav.search),
  redirect: (to: string) => { throw new Error(`redirect ${to}`) },
}))
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean; prefetch?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    delete attrs.prefetch
    return h('a', { href, ...attrs }, children)
  },
}))
vi.mock('server-only', () => ({}))
vi.mock('@/actions/announcements', () => ({ deleteAnnouncementAction: vi.fn() }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/champion/login' }))

// ── A fake Supabase that records every query ────────────────────────────────
type Call = [string, ...unknown[]]
const db = vi.hoisted(() => ({
  queries: [] as { client: string; table: string; calls: Call[] }[],
  rpcs: [] as unknown[],
  rows: [] as object[],
  perms: { publish_club_announcements: true, delete_announcements: true } as Record<string, boolean>,
}))
function client(name: string) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) },
    rpc: async (fn: string, args: { p_permission: string }) => { db.rpcs.push([fn, args]); return { data: db.perms[args.p_permission], error: null } },
    from(table: string) {
      const q = { client: name, table, calls: [] as Call[] }
      db.queries.push(q)
      const b: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'order']) b[m] = (...a: unknown[]) => { q.calls.push([m, ...a]); return b }
      b.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: table === 'clubs' ? [{ id: 'mine', name: 'ZZ Practice Club' }, { id: 'other', name: 'ZZ Harbour Club' }] : db.rows, error: null }).then(ok)
      return b
    },
  }
}
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client('user') }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => client('admin') }))

const DIR = 'app/(dashboard)/champion/announcements'
const NOW = new Date('2026-12-18T09:00:00Z') // 2:30 pm in Sri Lanka
const ann = (id: string, over: Partial<ChampionAnnouncement> = {}): ChampionAnnouncement => ({
  id, title: `ZZ ${id}`, body: 'Body text.', publish_date: '2026-12-10T03:00:00Z', expiry_date: null, priority: 'standard', audience: 'all',
  status: 'published', is_pinned: false, is_all_clubs: false, club_names: [], canManage: false, recipient_count: null, ...over,
})

describe('search: the whole phrase, ignoring case, in the title or the message', () => {
  const a = ann('a', { title: 'Hall closed for repairs', body: 'Sessions move to Room 2.\nSee the noticeboard.' })
  it('finds the phrase in the title or the message', () => {
    expect(matchesSearch(a, 'HALL CLOSED')).toBe(true)
    expect(matchesSearch(a, 'room 2')).toBe(true)
    expect(matchesSearch(a, 'the noticeboard')).toBe(true)
    expect(matchesSearch(a, '  ')).toBe(true)
  })
  it('the whole phrase, not separate words', () => {
    expect(matchesSearch(a, 'closed hall')).toBe(false)
    expect(matchesSearch(a, 'repairs sessions')).toBe(false)
  })
  it('not the audience or club names', () => {
    const club = ann('b', { audience: 'specific_clubs', club_names: ['ZZ Harbour Club'] })
    expect(filterAnnouncements([club], { q: 'harbour', audience: '', status: 'all' }, NOW)).toEqual([])
  })
})

describe('status, Sri Lanka times and the side cards', () => {
  const rows = [
    ann('draft', { status: 'draft', publish_date: '2026-12-24T03:30:00Z' }),
    ann('soon', { publish_date: '2026-12-21T03:30:00Z' }),
    ann('later', { publish_date: '2026-12-28T03:30:00Z' }),
    ann('live', { is_pinned: true, publish_date: '2026-12-14T11:30:00Z', expiry_date: '2026-12-19T14:30:00Z' }),
    ann('old-pin', { is_pinned: true, publish_date: '2026-12-01T03:30:00Z' }),
    ann('gone', { is_pinned: true, publish_date: '2026-11-01T03:30:00Z', expiry_date: '2026-11-30T18:29:00Z' }),
  ]
  it('tabs and the count line', () => {
    expect(rows.map(r => announcementTab(r, NOW))).toEqual(['drafts', 'scheduled', 'scheduled', 'active', 'active', 'expired'])
    const c = tabCounts(rows, NOW)
    expect(c).toEqual({ all: 6, active: 2, scheduled: 2, drafts: 1, expired: 1 })
    expect(countsLine(c)).toBe('2 active, 2 scheduled, 1 in draft.')
  })
  it('the date line in Sri Lanka time', () => {
    expect(whenLine(rows[0], NOW)).toBe('Not published yet')
    expect(whenLine(rows[1], NOW)).toBe('Scheduled for 21 Dec 2026, 9:00 am')
    expect(whenLine(rows[3], NOW)).toBe('Published 14 Dec 2026, 5:00 pm · Expires 19 Dec 2026, 8:00 pm')
    expect(whenLine(rows[5], NOW)).toBe('Published 1 Nov 2026, 9:00 am · Expires 30 Nov 2026, 11:59 pm')
  })
  it('Pinned: pinned and showing now, newest first; Coming up: scheduled, soonest first — both from the loaded list only', () => {
    expect(pinnedNow(rows, NOW).map(r => r.id)).toEqual(['live', 'old-pin'])
    expect(comingUp(rows, NOW).map(r => r.id)).toEqual(['soon', 'later'])
    expect(comingUp([], NOW)).toEqual([])
  })
  it('audience in the live wording', () => {
    expect(audienceText(ann('x'))).toBe('All Champions & Gatekeepers')
    expect(audienceText(ann('x', { audience: 'champions' }))).toBe('Champions Only')
    expect(audienceText(ann('x', { audience: 'specific_clubs', is_all_clubs: true }))).toBe('All Clubs')
    expect(audienceText(ann('x', { audience: 'specific_clubs', club_names: ['ZZ Harbour Club', 'ZZ Practice Club'] }))).toBe('Selected Clubs: ZZ Harbour Club, ZZ Practice Club')
  })
  it('the address', () => {
    expect(parseListParams({ q: ' hall ', audience: 'specific_clubs', status: 'drafts' })).toEqual({ q: 'hall', audience: 'specific_clubs', status: 'drafts' })
    expect(parseListParams({ audience: 'gatekeepers', status: 'x' })).toEqual({ q: '', audience: '', status: 'all' })
    expect(listHref({ q: 'hall', audience: 'champions', status: 'active' }, 'a1')).toBe('/champion/announcements?q=hall&audience=champions&status=active&view=a1')
    expect(listHref({ q: '', audience: '', status: 'all' })).toBe('/champion/announcements')
  })
})

describe('loading (what the database lets the Champion read, plus the one club-names read as before)', () => {
  beforeEach(() => { db.queries = []; db.rpcs = []; db.rows = []; db.perms = { publish_club_announcements: true, delete_announcements: true } })
  const load = async () => {
    const { default: Page } = await import('./page')
    return (await Page()) as ReactElement<{ rows: ChampionAnnouncement[]; canPublish: boolean; canDelete: boolean }>
  }
  const raw = (id: string, created_by: string, over: object = {}) => ({
    id, title: id, body: 'b', publish_date: '2026-12-10T03:00:00Z', expiry_date: null, priority: 'standard', audience: 'specific_clubs', status: 'published',
    created_by, is_pinned: false, is_all_clubs: false, announcement_clubs: [{ club_id: 'other' }, { club_id: 'mine' }], announcement_recipients: [{ count: 2 }], ...over,
  })

  it('the admin client reads only club id and name, exactly as before', async () => {
    await load()
    expect(db.queries.filter(q => q.client === 'admin')).toEqual([{ client: 'admin', table: 'clubs', calls: [['select', 'id, name']] }])
  })

  it('no filters of its own: the database decides; same order as before; the same two permission checks', async () => {
    await load()
    const [q] = db.queries.filter(x => x.client === 'user')
    expect(q.table).toBe('announcements')
    expect(q.calls.map(c => c[0])).toEqual(['select', 'order', 'order'])
    expect(q.calls.slice(1)).toEqual([['order', 'created_at', { ascending: false }], ['order', 'id']])
    expect(db.rpcs).toEqual([['cert_can', { p_permission: 'publish_club_announcements' }], ['cert_can', { p_permission: 'delete_announcements' }]])
  })

  it('Edit and Delete only on own announcements with the publish permission; people counted on own ones only', async () => {
    db.rows = [raw('mine', 'me'), raw('theirs', 'someone')]
    let page = await load()
    expect(page.props.rows.map(r => [r.id, r.canManage, r.recipient_count, r.club_names.join(' | ')])).toEqual([
      ['mine', true, 2, 'ZZ Harbour Club | ZZ Practice Club'], ['theirs', false, null, 'ZZ Harbour Club | ZZ Practice Club'],
    ])
    db.perms.publish_club_announcements = false
    page = await load()
    expect(page.props.rows.map(r => r.canManage)).toEqual([false, false])
    expect(page.props.canPublish).toBe(false)
  })

  it('no other admin use, no service key, and only the delete button from the Super Admin folder', () => {
    const files = readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.includes('@modal') && !f.includes('[id]') && !f.startsWith('new') && f !== 'champion-announcement-context.ts')
    for (const f of files) {
      const src = readFileSync(`${DIR}/${f}`, 'utf8')
      expect(src, f).not.toMatch(/SERVICE_ROLE|SERVICE_KEY/)
      const sa = [...src.matchAll(/from\s+['"]@\/app\/\(dashboard\)\/super-admin\/announcements\/([^'"]+)['"]/g)].map(m => m[1])
      expect(sa.every(m => m === 'announcement-delete-button'), `${f}: ${sa}`).toBe(true)
      expect((src.match(/createAdminClient\(\)/g) ?? []).length, f).toBe(f === 'page.tsx' ? 1 : 0)
    }
  })
})

describe('the page', () => {
  const rows = [
    ann('mine', { title: 'ZZ Hall closed for repairs', body: 'Sessions move to Room 2.', priority: 'urgent', audience: 'specific_clubs', club_names: ['ZZ Practice Club'], canManage: true, recipient_count: 0, expiry_date: '2026-12-31T12:30:00Z' }),
    ann('sched', { title: 'ZZ January cohort sign-up', audience: 'specific_clubs', club_names: ['ZZ Practice Club'], publish_date: '2026-12-21T03:30:00Z' }),
    ann('pin', { title: 'ZZ Updated crisis contact sheet', body: 'Read the new version.\n\n- Check the new numbers', priority: 'mandatory', is_pinned: true }),
  ]
  const show = async (over: Record<string, unknown> = {}, search = '') => {
    nav.search = search
    const { AnnouncementsList } = await import('./announcements-list')
    return render(h(AnnouncementsList, { rows, nowIso: NOW.toISOString(), canPublish: true, canDelete: true, ...over } as never))
  }
  beforeEach(() => { nav.replace.mockClear(); nav.push.mockClear() })
  afterEach(cleanup)

  it('header and Add New Announcement only with the publish permission, as before', async () => {
    await show()
    expect(screen.getByText('Platform-wide updates plus announcements for your club.')).toBeTruthy()
    expect(screen.getByText('2 active, 1 scheduled, 0 in draft.')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Add New Announcement/ }).getAttribute('href')).toBe('/champion/announcements/new')
    cleanup()
    await show({ canPublish: false })
    expect(screen.queryByRole('link', { name: /Add New Announcement/ })).toBeNull()
  })

  it('Edit and Delete only where allowed, as before; never in the message panel', async () => {
    await show({ canDelete: false })
    expect(screen.getAllByRole('link', { name: /^Edit / }).map(a => a.getAttribute('href'))).toEqual(['/champion/announcements/mine/edit'])
    expect(screen.queryByRole('button', { name: 'Delete announcement' })).toBeNull()
    cleanup()
    await show()
    expect(screen.getAllByRole('button', { name: 'Delete announcement' })).toHaveLength(1)
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'View ZZ Hall closed for repairs' })) })
    const panel = screen.getByRole('dialog')
    expect(within(panel).queryByRole('link', { name: /Edit/ })).toBeNull()
    expect(within(panel).queryByRole('button', { name: /Delete/ })).toBeNull()
    expect(within(panel).getByText('Everyone in the club')).toBeTruthy()
    expect(nav.push).toHaveBeenLastCalledWith('/champion/announcements?view=mine', { scroll: false })
  })

  it('the panel shows the whole message and says View only when the Champion can’t change it', async () => {
    await show({}, 'view=pin')
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByText(/Check the new numbers/)).toBeTruthy()
    expect(within(panel).getByText('View only')).toBeTruthy()
    expect(within(panel).getByText('10 Dec 2026, 8:30 am (Sri Lanka time)')).toBeTruthy()
  })

  it('filters go into the address with replace and { scroll: false }', async () => {
    await show()
    act(() => { fireEvent.click(screen.getByRole('tab', { name: /Scheduled/ })) })
    expect(nav.replace).toHaveBeenLastCalledWith('/champion/announcements?status=scheduled', { scroll: false })
    expect(screen.getAllByRole('heading', { level: 3 }).map(x => x.textContent)).toEqual(['ZZ January cohort sign-up'])
  })

  it('search in the message text, from the address; Clear filters when nothing matches', async () => {
    await show({}, 'q=room%202')
    expect(screen.getByRole('searchbox').getAttribute('placeholder')).toBe('Search announcements')
    expect(screen.getAllByRole('heading', { level: 3 }).map(x => x.textContent)).toEqual(['ZZ Hall closed for repairs'])
    cleanup()
    await show({}, 'q=zzqx')
    expect(screen.getByText('No announcements match your filters.')).toBeTruthy()
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Clear filters' })) })
    expect(nav.replace).toHaveBeenLastCalledWith('/champion/announcements', { scroll: false })
  })

  it('Pinned and Coming up list loaded announcements and open them', async () => {
    await show()
    const pinned = screen.getByRole('heading', { name: 'Pinned' }).closest('section')!
    expect(within(pinned).getAllByRole('button').map(b => b.textContent)).toEqual([expect.stringContaining('ZZ Updated crisis contact sheet')])
    const next = screen.getByRole('heading', { name: 'Coming up' }).closest('section')!
    const row = within(next).getByRole('button', { name: /ZZ January cohort sign-up/ })
    expect(row.textContent).toContain('21 Dec, 9:00 am · Selected Clubs: ZZ Practice Club')
    act(() => { fireEvent.click(row) })
    expect(nav.push).toHaveBeenLastCalledWith('/champion/announcements?view=sched', { scroll: false })
  })

  it('the Audience menu uses the prototype wording (QA 22 Dec 2026)', async () => {
    const { AUDIENCE_FILTER_LABEL } = await import('./announcement-list')
    expect(AUDIENCE_FILTER_LABEL).toEqual({ all: 'All Champions & Gatekeepers', champions: 'Champions Only', specific_clubs: 'Your club' })
  })

  it('a long title with no spaces wraps inside its card (QA 22 Dec 2026)', async () => {
    await show()
    const title = screen.getByRole('button', { name: 'ZZ Hall closed for repairs' }).className
    expect(title).toContain('max-w-full')
    expect(title).toContain('[overflow-wrap:anywhere]')
  })

  it('no announcements: the live message and link, unchanged', async () => {
    await show({ rows: [], canPublish: false })
    expect(screen.getByText('No announcements yet.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Create your first announcement →' }).getAttribute('href')).toBe('/champion/announcements/new')
    expect(screen.getByText('Nothing pinned.')).toBeTruthy()
    expect(screen.getByText('Nothing is scheduled.')).toBeTruthy()
  })
})
