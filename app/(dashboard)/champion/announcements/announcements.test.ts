// @vitest-environment jsdom
// Champion Announcements (Champion redesign 12): what the database lets the
// Champion read, searched in the title and message; status and audience
// filters in the address with router.replace; the message panel; Pinned and
// Coming up from the loaded announcements only; create, edit and delete as before.
// Redesign 13: the New / Edit sheet (same fields, actions and wording), Delete
// by the delete permission alone (the action's and the database's rule), and
// "Create your first announcement" only with the publish permission.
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
vi.mock('@/actions/announcements', () => ({
  deleteAnnouncementAction: vi.fn(), createAnnouncementAction: vi.fn(), updateAnnouncementAction: vi.fn(),
  searchCohortPeopleAction: vi.fn(async () => [{ id: 'g1', full_name: 'ZZ Alex Perera', role: 'gatekeeper', club_id: 'mine' }]),
  cohortPeopleByIdsAction: vi.fn(async () => []),
  countAnnouncementRecipientsAction: vi.fn(async () => ({ count: 6 })),
}))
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
      for (const m of ['select', 'eq', 'or', 'order']) b[m] = (...a: unknown[]) => { q.calls.push([m, ...a]); return b }
      b.maybeSingle = async () => ({ data: table === 'profiles' ? { club_id: 'mine' } : null, error: null })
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
  status: 'published', is_pinned: false, is_all_clubs: false, club_names: [], canManage: false, canDelete: false, recipient_count: null, ...over,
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
    return (await Page()) as ReactElement<{ rows: ChampionAnnouncement[]; canPublish: boolean }>
  }
  const raw = (id: string, created_by: string, over: object = {}) => ({
    id, title: id, body: 'b', publish_date: '2026-12-10T03:00:00Z', expiry_date: null, priority: 'standard', audience: 'specific_clubs', status: 'published',
    created_by, is_pinned: false, is_all_clubs: false, announcement_clubs: [{ club_id: 'other' }, { club_id: 'mine' }], announcement_recipients: [{ count: 2 }], ...over,
  })

  it('the admin client reads only club id and name, exactly as before', async () => {
    await load()
    expect(db.queries.filter(q => q.client === 'admin')).toEqual([{ client: 'admin', table: 'clubs', calls: [['select', 'id, name']] }])
  })

  it('one filter (HMM-564): someone else\'s draft or scheduled announcement is left out; same order; the same two permission checks', async () => {
    await load()
    const [q] = db.queries.filter(x => x.client === 'user')
    expect(q.table).toBe('announcements')
    expect(q.calls.map(c => c[0])).toEqual(['select', 'or', 'order', 'order'])
    expect(q.calls[1][1]).toMatch(/^created_by\.eq\.me,and\(status\.eq\.published,publish_date\.lte\.\d{4}-\d\d-\d\dT[\d:.]+Z\)$/)
    expect(q.calls.slice(2)).toEqual([['order', 'created_at', { ascending: false }], ['order', 'id']])
    expect(db.rpcs).toEqual([['cert_can', { p_permission: 'publish_club_announcements' }], ['cert_can', { p_permission: 'delete_announcements' }]])
  })

  it('Edit only on own announcements with the publish permission; people counted on own ones only', async () => {
    const own = { announcement_clubs: [{ club_id: 'mine' }] }
    db.rows = [raw('mine', 'me', own), raw('theirs', 'someone'), raw('old-club', 'me')]
    let page = await load()
    expect(page.props.rows.map(r => [r.id, r.canManage, r.recipient_count, r.club_names.join(' | ')])).toEqual([
      ['mine', true, 2, 'ZZ Practice Club'], ['theirs', false, null, 'ZZ Harbour Club | ZZ Practice Club'],
      // HMM-W2: their own post that's also for another club (from before a move) is read-only.
      ['old-club', false, 2, 'ZZ Harbour Club | ZZ Practice Club'],
    ])
    db.perms.publish_club_announcements = false
    page = await load()
    expect(page.props.rows.map(r => r.canManage)).toEqual([false, false, false])
    expect(page.props.canPublish).toBe(false)
  })

  it('Delete on own announcements with the delete permission alone, as the action and the database allow (redesign 13)', async () => {
    db.rows = [raw('mine', 'me'), raw('theirs', 'someone')]
    const rule = async (publish: boolean, del: boolean) => {
      db.perms = { publish_club_announcements: publish, delete_announcements: del }
      return (await load()).props.rows.map(r => [r.id, r.canDelete])
    }
    expect(await rule(true, true)).toEqual([['mine', true], ['theirs', false]])
    expect(await rule(false, true)).toEqual([['mine', true], ['theirs', false]]) // publish no longer needed
    expect(await rule(true, false)).toEqual([['mine', false], ['theirs', false]])
    expect(await rule(false, false)).toEqual([['mine', false], ['theirs', false]])
  })

  it('no other admin use, no service key, and only unchanged form parts from the Super Admin folder', () => {
    const files = readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.includes('@modal') && !f.includes('[id]') && !f.startsWith('new') && f !== 'champion-announcement-context.ts')
    for (const f of files) {
      const src = readFileSync(`${DIR}/${f}`, 'utf8')
      expect(src, f).not.toMatch(/SERVICE_ROLE|SERVICE_KEY/)
      const sa = [...src.matchAll(/from\s+['"]@\/app\/\(dashboard\)\/super-admin\/announcements\/([^'"]+)['"]/g)].map(m => m[1])
      expect(sa.every(m => ['announcement-form', 'sheet-fields'].includes(m)), `${f}: ${sa}`).toBe(true)
      expect(src, f).not.toMatch(/from\s+['"][^'"]*announcement-delete-button['"]/)
      expect((src.match(/createAdminClient\(\)/g) ?? []).length, f).toBe(f === 'page.tsx' ? 1 : 0)
    }
  })
})

describe('the page', () => {
  const rows = [
    ann('mine', { title: 'ZZ Hall closed for repairs', body: 'Sessions move to Room 2.', priority: 'urgent', audience: 'specific_clubs', club_names: ['ZZ Practice Club'], canManage: true, canDelete: true, recipient_count: 0, expiry_date: '2026-12-31T12:30:00Z' }),
    ann('sched', { title: 'ZZ January cohort sign-up', audience: 'specific_clubs', club_names: ['ZZ Practice Club'], publish_date: '2026-12-21T03:30:00Z' }),
    ann('pin', { title: 'ZZ Updated crisis contact sheet', body: 'Read the new version.\n\n- Check the new numbers', priority: 'mandatory', is_pinned: true }),
  ]
  const show = async (over: Record<string, unknown> = {}, search = '') => {
    nav.search = search
    const { AnnouncementsList } = await import('./announcements-list')
    return render(h(AnnouncementsList, { rows, nowIso: NOW.toISOString(), canPublish: true, ...over } as never))
  }
  beforeEach(() => { nav.replace.mockClear(); nav.push.mockClear() })
  afterEach(cleanup)

  it('header and Add New Announcement only with the publish permission, as before', async () => {
    await show()
    expect(screen.getByText(/^Platform-wide updates plus announcements for your club\./)).toBeTruthy()
    expect(screen.getByText(/ 2 active, 1 scheduled, 0 in draft\.$/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Add New Announcement/ }).getAttribute('href')).toBe('/champion/announcements/new')
    cleanup()
    await show({ canPublish: false })
    expect(screen.queryByRole('link', { name: /Add New Announcement/ })).toBeNull()
  })

  it('Edit and Delete only where allowed, on the card and in the message panel (QA 22 Dec 2026)', async () => {
    await show({ rows: rows.map(r => ({ ...r, canDelete: false })) })
    expect(screen.getAllByRole('link', { name: /^Edit / }).map(a => a.getAttribute('href'))).toEqual(['/champion/announcements/mine/edit'])
    expect(screen.queryByRole('button', { name: /^Delete ZZ/ })).toBeNull()
    cleanup()
    await show()
    expect(screen.getAllByRole('button', { name: /^Delete ZZ/ })).toHaveLength(1)
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'View ZZ Hall closed for repairs' })) })
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByRole('link', { name: 'Edit' }).getAttribute('href')).toBe('/champion/announcements/mine/edit')
    expect(within(panel).queryByText('View only')).toBeNull()
    expect(within(panel).getByText('Everyone in the club')).toBeTruthy()
    expect(nav.push).toHaveBeenLastCalledWith('/champion/announcements?view=mine', { scroll: false })
    act(() => { fireEvent.click(within(panel).getByRole('button', { name: 'Delete' })) })
    expect(screen.getByRole('alertdialog', { name: 'Delete this announcement?' })).toBeTruthy()
  })

  it('the panel: Delete without Edit with the delete permission alone; View only with neither (QA 22 Dec 2026)', async () => {
    await show({ canPublish: false, rows: rows.map(r => (r.id === 'mine' ? { ...r, canManage: false, canDelete: true } : r)) }, 'view=mine')
    let panel = screen.getByRole('dialog')
    expect(within(panel).getByRole('button', { name: 'Delete' })).toBeTruthy()
    expect(within(panel).queryByRole('link', { name: 'Edit' })).toBeNull()
    cleanup()
    await show({}, 'view=pin')
    panel = screen.getByRole('dialog')
    expect(within(panel).queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(within(panel).queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(within(panel).getByText('View only')).toBeTruthy()
  })

  it('the panel shows the whole message and says View only when the Champion can’t change it', async () => {
    await show({}, 'view=pin')
    const panel = screen.getByRole('dialog')
    expect(within(panel).getByText(/Check the new numbers/)).toBeTruthy()
    expect(within(panel).getByText('View only')).toBeTruthy()
    expect(within(panel).getByText('10 Dec 2026, 8:30 am (Sri Lanka time)')).toBeTruthy()
  })

  it('the status buttons sit in the toolbar, the menu shows only the choice, and the counts join the intro (HMM-548)', async () => {
    await show()
    const group = screen.getByRole('group', { name: 'Announcement status' })
    expect(within(group).getAllByRole('button').map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false', 'false'])
    expect(group.parentElement!.querySelector('input[type=search]')).toBeTruthy()
    expect(within(group.parentElement!).queryByText('Audience:')).toBeNull()
    expect(screen.getByText(/^Platform-wide updates plus announcements for your club\. \d+ active, \d+ scheduled, \d+ in draft\.$/)).toBeTruthy()
  })

  it('filters go into the address with replace and { scroll: false }', async () => {
    await show()
    act(() => { fireEvent.click(screen.getByRole('button', { name: /^Scheduled/ })) })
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

  it('Delete without Edit when the Champion may delete but not publish (redesign 13)', async () => {
    await show({ canPublish: false, rows: rows.map(r => (r.id === 'mine' ? { ...r, canManage: false, canDelete: true } : r)) })
    expect(screen.queryByRole('link', { name: /^Edit / })).toBeNull()
    expect(screen.getAllByRole('button', { name: /^Delete ZZ/ })).toHaveLength(1)
  })

  it('Delete opens the "Delete this announcement?" box, sends the same action, and says why when it fails (QA 22 Dec 2026)', async () => {
    const { deleteAnnouncementAction } = await import('@/actions/announcements')
    const del = vi.mocked(deleteAnnouncementAction)
    del.mockReset()
    del.mockResolvedValueOnce({ error: "You don't have permission to delete announcements." }).mockResolvedValueOnce({})
    await show()
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Delete ZZ Hall closed for repairs' })) })
    let box = screen.getByRole('alertdialog', { name: 'Delete this announcement?' })
    expect(within(box).getByText('ZZ Hall closed for repairs')).toBeTruthy()
    expect(within(box).getByText('It will be removed for everyone straight away. This can’t be undone.')).toBeTruthy()
    act(() => { fireEvent.click(within(box).getByRole('button', { name: 'Cancel' })) })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(del).not.toHaveBeenCalled()
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Delete ZZ Hall closed for repairs' })) })
    box = screen.getByRole('alertdialog')
    await act(async () => { fireEvent.click(within(box).getByRole('button', { name: 'Yes, delete' })) })
    expect((del.mock.calls[0][0] as FormData).get('announcement_id')).toBe('mine')
    expect(within(box).getByRole('alert').textContent).toBe("You don't have permission to delete announcements.")
    await act(async () => { fireEvent.click(within(box).getByRole('button', { name: 'Yes, delete' })) })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Announcement deleted.')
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

  it('no announcements: the live message; the link only with the publish permission', async () => {
    await show({ rows: [] })
    expect(screen.getByRole('link', { name: 'Create your first announcement →' }).getAttribute('href')).toBe('/champion/announcements/new')
    cleanup()
    await show({ rows: [], canPublish: false })
    expect(screen.getByText('No announcements yet.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Create your first announcement →' })).toBeNull()
    expect(screen.getByText('Nothing pinned.')).toBeTruthy()
    expect(screen.getByText('Nothing is scheduled.')).toBeTruthy()
  })
})

describe('New / Edit announcement sheet (redesign 13)', () => {
  const club = { id: 'mine', name: 'ZZ Practice Club' }
  afterEach(cleanup)
  const names = (form: HTMLFormElement) => new Set([...form.querySelectorAll('[name]')].map(e => e.getAttribute('name')))

  it('New: today’s heading, labels and buttons; the audience is their own club', async () => {
    const { ChampionAnnouncementSheetModal } = await import('./announcement-form-sheet')
    await act(async () => { render(h(ChampionAnnouncementSheetModal, { ownClub: club, canPublish: true })) })
    const sheet = screen.getByRole('dialog', { name: 'Create New Announcement' })
    expect(within(sheet).getByText('Broadcast news, protocol updates, and event alerts across the platform')).toBeTruthy()
    const form = sheet.querySelector('form')!
    const fd = new FormData(form)
    expect([fd.get('audience'), fd.get('club_scope'), fd.getAll('club_ids'), fd.get('priority'), fd.get('schedule_mode')]).toEqual(['specific_clubs', 'selected', ['mine'], 'standard', 'now'])
    for (const n of ['title', 'body', 'is_pinned']) expect(names(form).has(n), n).toBe(true)
    for (const l of ['Announcement Title', 'Announcement Content']) expect(within(sheet).getByLabelText(new RegExp('^' + l))).toBeTruthy()
    for (const t of ['Target Audience & Visibility', 'Priority & Urgency Level', 'Publication Schedule', 'Your club', 'ZZ Practice Club', 'Standard Notice', 'Mandatory / Sign-off', 'Urgent Broadcast', 'Pin to top of Gatekeeper feed', 'Markdown / Rich Text'])
      expect(within(sheet).getAllByText(t).length, t).toBeGreaterThan(0)
    // HMM-W1: Everyone is an explicit choice, posted as people_mode.
    expect(new FormData(form).get('people_mode')).toBe('everyone')
    expect(await within(sheet).findByText('This announcement will reach 6 people (each receives it once).')).toBeTruthy()
    await act(async () => { fireEvent.click(within(sheet).getByRole('radio', { name: 'Only people I pick' })) })
    expect(new FormData(form).get('people_mode')).toBe('chosen')
    expect(await within(sheet).findByText('ZZ Alex Perera')).toBeTruthy()
    expect(within(sheet).getByText('Pick at least one person to send it to.')).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: 'Save as Draft' }).getAttribute('value')).toBe('draft')
    expect(within(sheet).getByRole('button', { name: /Publish Announcement/ }).getAttribute('value')).toBe('publish')
    expect(within(sheet).queryByText(/Preview/)).toBeNull()
  })

  it('Edit: today’s Status choice sends the same intent; Save Changes', async () => {
    const { ChampionAnnouncementSheetModal } = await import('./announcement-form-sheet')
    const announcement = { id: 'a1', title: 'ZZ Hall closed', body: 'Room 2.', priority: 'urgent', audience: 'specific_clubs', status: 'draft', is_pinned: true,
      is_all_clubs: false, club_ids: ['mine'], recipient_ids: [], publish_date: null, expiry_date: null }
    await act(async () => { render(h(ChampionAnnouncementSheetModal, { ownClub: club, canPublish: true, announcement } as never)) })
    const sheet = screen.getByRole('dialog', { name: 'Edit Announcement' })
    const form = sheet.querySelector('form')!
    expect([new FormData(form).get('announcement_id'), new FormData(form).get('intent'), new FormData(form).get('priority'), new FormData(form).get('is_pinned')]).toEqual(['a1', 'draft', 'urgent', 'true'])
    act(() => { fireEvent.click(within(sheet).getByRole('radio', { name: 'Published' })) })
    expect(new FormData(form).get('intent')).toBe('publish')
    expect(within(sheet).getByRole('button', { name: 'Save Changes' })).toBeTruthy()
  })

  it('without the publish permission: today’s message, no form', async () => {
    const { ChampionAnnouncementSheetModal } = await import('./announcement-form-sheet')
    const { NO_PERMISSION_MESSAGE } = await import('./permission-message')
    render(h(ChampionAnnouncementSheetModal, { ownClub: club, canPublish: false }))
    const sheet = screen.getByRole('dialog', { name: 'Create New Announcement' })
    expect(within(sheet).getByRole('alert').textContent).toBe(NO_PERMISSION_MESSAGE)
    expect(sheet.querySelector('form')).toBeNull()
  })

  it('the same routes and checks as before, now showing the Champion sheet', () => {
    const read = (f: string) => readFileSync(`${DIR}/${f}`, 'utf8')
    for (const f of ['new/page.tsx', '[id]/edit/page.tsx', '@modal/(.)new/page.tsx', '@modal/(.)[id]/edit/page.tsx']) {
      const src = read(f)
      expect(src, f).toMatch(/ChampionAnnouncementSheet(Modal|Standalone)[^\n]*canPublish=\{ctx\.canPublish\}/)
      expect(src, f).toMatch(/championAnnouncementContext\(\)/)
      expect(src, f).not.toMatch(/create-announcement-form|super-admin\/announcements\/announcement-form'|createAdminClient/)
    }
    for (const f of ['[id]/edit/page.tsx', '@modal/(.)[id]/edit/page.tsx']) expect(read(f), f).toMatch(/loadOwnAnnouncement\(id, ctx\.userId\)[\s\S]*notFound\(\)/)
  })
})
