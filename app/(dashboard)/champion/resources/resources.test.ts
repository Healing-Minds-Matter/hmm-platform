// @vitest-environment jsdom
// Champion Learning Resources (Champion redesign 14): read only; search in
// title, category and description; ordered by publication date; filters, sort
// and layout in the URL with router.replace; resources open exactly as before.
import { readFileSync, readdirSync } from 'node:fs'
import { createElement as h } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  categoryOptions, filterResources, formatDate, formatLabel, listHref, matchesSearch, moreResources, openLabel,
  parseListParams, sortResources, typeCounts, type ChampionResource,
} from './resource-list'
// Loaded once with the file (vi.mock above is hoisted), not inside a test: the
// first load of the page and its shared parts is slow on a busy machine and
// used to eat into the first page test's 5 s limit.
import { ResourcesList } from './resources-list'

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), search: '' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace, push: nav.push, refresh: nav.refresh }),
  useSearchParams: () => new URLSearchParams(nav.search),
}))
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h('a', { href, ...rest }, children) }))
vi.mock('server-only', () => ({}))

const DIR = 'app/(dashboard)/champion/resources'

const res = (id: string, over: Partial<ChampionResource> = {}): ChampionResource => ({
  id, title: `Title ${id}`, description: null, type: 'article', category: null, publication_date: '2026-01-01',
  created_at: '2026-01-01T00:00:00Z', content_url: null, has_text: false, link: null, ...over,
})
const P = parseListParams({})

describe('search: the whole phrase, ignoring case, in the title, category or description', () => {
  const r = res('a', { title: 'Spotting the Warning Signs', category: 'Crisis Support', description: 'What to look out for in a young person.' })

  it('finds the phrase in the title, the category or the description', () => {
    expect(matchesSearch(r, 'warning signs')).toBe(true)
    expect(matchesSearch(r, 'CRISIS')).toBe(true)
    expect(matchesSearch(r, 'young person')).toBe(true)
    expect(matchesSearch(r, '  ')).toBe(true)
  })

  it('matches the whole phrase, not separate words', () => {
    expect(matchesSearch(r, 'signs warning')).toBe(false)
    expect(matchesSearch(r, 'warning person')).toBe(false)
  })

  it('does not search the article text or tags', () => {
    const withBody = { ...res('b', { title: 'Self-care' }), content_text: 'burnout', tags: ['burnout'] }
    expect(filterResources([withBody], { ...P, q: 'burnout' })).toEqual([])
  })

  it('treats % and _ as plain text', () => {
    expect(matchesSearch(res('c', { title: '100% ready' }), '100%')).toBe(true)
    expect(matchesSearch(res('d', { title: 'Abc' }), 'a_c')).toBe(false)
  })
})

describe('order: by publication date', () => {
  const rows = [
    res('old-pub-new-added', { publication_date: '2026-08-01', created_at: '2026-12-17T00:00:00Z' }),
    res('new-pub-old-added', { publication_date: '2026-12-10', created_at: '2026-01-01T00:00:00Z' }),
    res('mid', { publication_date: '2026-10-05', created_at: '2026-06-01T00:00:00Z' }),
  ]
  it('newest published first by default, oldest first when chosen; not by date added', () => {
    expect(sortResources(rows, 'newest').map(r => r.id)).toEqual(['new-pub-old-added', 'mid', 'old-pub-new-added'])
    expect(sortResources(rows, 'oldest').map(r => r.id)).toEqual(['old-pub-new-added', 'mid', 'new-pub-old-added'])
  })
  it('the same date: newest added first, then id', () => {
    const same = [res('b', { created_at: '2026-01-01T00:00:00Z' }), res('c', { created_at: '2026-02-01T00:00:00Z' }), res('a', { created_at: '2026-01-01T00:00:00Z' })]
    expect(sortResources(same, 'newest').map(r => r.id)).toEqual(['c', 'a', 'b'])
  })
})

describe('list rules', () => {
  it('URL: today’s names (q, type, category, sort) plus view; unknown values fall back', () => {
    const p = parseListParams({ q: ' signs ', type: 'video', category: 'Toolkits', sort: 'oldest', view: 'cards' })
    expect(p).toEqual({ q: 'signs', type: 'video', category: 'Toolkits', sort: 'oldest', view: 'cards' })
    expect(listHref(p)).toBe('/champion/resources?q=signs&category=Toolkits&sort=oldest&type=video&view=cards')
    expect(parseListParams({ type: 'other', sort: 'x', view: 'grid' })).toEqual({ q: '', type: '', category: '', sort: 'newest', view: 'list' })
    expect(listHref(P)).toBe('/champion/resources')
  })

  it('type counts over every resource; categories A to Z with counts', () => {
    const rows = [res('1', { type: 'video', category: 'B' }), res('2', { type: 'video', category: 'A' }), res('3', { type: 'other', category: ' B ' })]
    expect(typeCounts(rows)).toEqual({ '': 3, video: 2, document: 0, article: 0 })
    expect(categoryOptions(rows)).toEqual([{ name: 'A', count: 1 }, { name: 'B', count: 2 }])
  })

  it('format from stored data only; open words as before; dates as 5 Dec 2026', () => {
    expect(formatLabel(res('1', { type: 'document', content_url: 'abc.pdf' }))).toBe('PDF')
    expect(formatLabel(res('2', { type: 'video', content_url: 'https://x.test/v' }))).toBe('Link')
    expect(formatLabel(res('3', { type: 'article', has_text: true }))).toBe('Text')
    expect(formatLabel(res('4', { type: 'document' }))).toBe('—')
    expect(['video', 'article', 'document', 'other'].map(openLabel)).toEqual(['Preview', 'Read', 'Download', 'Download'])
    expect(formatDate('2026-12-05')).toBe('5 Dec 2026')
  })

  it('more resources: same category first, then same type, at most 3, never itself', () => {
    const me = res('me', { type: 'video', category: 'A' })
    const all = [me, res('a1', { category: 'A', publication_date: '2026-02-01' }), res('v1', { type: 'video', category: 'B' }), res('x', { category: 'C' }), res('a2', { category: 'A', publication_date: '2026-03-01' }), res('v2', { type: 'video' })]
    expect(moreResources(me, all).map(r => r.id)).toEqual(['a2', 'a1', 'v1'])
  })
})

describe('loading (the Champion’s own session, published only, links as before)', () => {
  function fakeSupabase(rows: object[]) {
    const asked: string[] = []
    const signed: [string, number][] = []
    const q = {
      select: () => q, eq: (c: string, v: string) => { asked.push(`${c}=${v}`); return q },
      maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
      then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
    }
    return {
      asked, signed,
      client: {
        from: () => q,
        storage: { from: () => ({ createSignedUrl: (p: string, s: number) => { signed.push([p, s]); return Promise.resolve({ data: { signedUrl: `signed:${p}` }, error: null }) } }) },
      },
    }
  }
  const row = (id: string, url: string | null) => ({ id, title: id, description: null, type: 'document', category: null, publication_date: '2026-01-01', created_at: '2026-01-01', content_url: url, content_text: null })

  it('asks for published resources; an external link as it is, a stored file as a 1-hour signed link', async () => {
    const { loadChampionResources } = await import('./resource-data')
    const f = fakeSupabase([row('ext', 'https://example.com/a.pdf'), row('file', 'abc.pdf'), row('none', null)])
    const { rows } = await loadChampionResources(f.client as never, { withLinks: true })
    expect(f.asked).toContain('status=published')
    expect(rows.map(r => r.link)).toEqual(['https://example.com/a.pdf', 'signed:abc.pdf', null])
    expect(f.signed).toEqual([['abc.pdf', 3600]])
  })

  it('reports a failed read, so the list can show its error', async () => {
    const { loadChampionResources } = await import('./resource-data')
    const failing = { from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: null, error: { message: 'down' } }) }) }) }
    expect(await loadChampionResources(failing as never, { withLinks: true })).toEqual({ rows: [], failed: true })
    const ok = fakeSupabase([])
    expect((await loadChampionResources(ok.client as never, { withLinks: true })).failed).toBe(false)
  })

  it('one resource: published only, and nothing for a malformed id', async () => {
    const { loadChampionResource } = await import('./resource-data')
    const f = fakeSupabase([row('11111111-1111-1111-1111-111111111111', null)])
    expect(await loadChampionResource(f.client as never, '11111111-1111-1111-1111-111111111111')).not.toBeNull()
    expect(f.asked).toContain('status=published')
    expect(await loadChampionResource(f.client as never, 'nope')).toBeNull()
  })

  it('no admin client, service key or Super Admin code in this folder', () => {
    for (const f of readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))) {
      const src = readFileSync(`${DIR}/${f}`, 'utf8')
      expect(src, f).not.toMatch(/createAdminClient|SERVICE_ROLE|SERVICE_KEY/)
      expect(src, f).not.toMatch(/from\s+['"][^'"]*(supabase\/admin|super-admin)/)
    }
  })
})

describe('the list page', () => {
  const rows = [
    res('a1', { title: 'Spotting the warning signs', type: 'article', category: 'Conversations', publication_date: '2026-12-10', has_text: true, description: 'What to look for.' }),
    res('v1', { title: 'Talking to a young person', type: 'video', category: 'Conversations', publication_date: '2026-11-20', content_url: 'https://example.com/v', link: 'https://example.com/v' }),
    res('d1', { title: 'Safety plan template', type: 'document', category: 'Toolkits', publication_date: '2026-12-01', content_url: 'x.pdf', link: 'https://signed/x.pdf' }),
  ]
  const show = async (search = '', list = rows) => {
    nav.search = search
    return render(h(ResourcesList, { rows: list }))
  }
  beforeEach(() => { nav.replace.mockClear(); nav.push.mockClear() })
  afterEach(cleanup)

  it('lists resources newest published first, with no add, edit or delete', async () => {
    const { container } = await show()
    expect(screen.getAllByRole('row').slice(1).map(r => within(r).getByRole('rowheader').textContent)).toEqual([
      expect.stringContaining('Spotting'), expect.stringContaining('Safety plan'), expect.stringContaining('Talking'),
    ])
    expect(container.textContent).not.toMatch(/\b(Add|Edit|Delete)\b/)
    expect(container.querySelector('a[href*="/edit"], a[href$="/new"]')).toBeNull()
    expect(screen.getByText('Showing 3 of 3 resources')).toBeTruthy()
  })

  it('every resource links to its page; content opens as before: the same link, in a new tab', async () => {
    await show()
    for (const r of rows) expect(screen.getAllByRole('link', { name: `View: ${r.title}` })[0].getAttribute('href')).toBe(`/champion/resources/${r.id}`)
    const open = screen.getByRole('link', { name: 'Download: Safety plan template (opens in a new tab)' })
    expect(open.getAttribute('href')).toBe('https://signed/x.pdf')
    expect(open.getAttribute('target')).toBe('_blank')
    expect(open.getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByRole('link', { name: 'Preview: Talking to a young person (opens in a new tab)' }).getAttribute('href')).toBe('https://example.com/v')
    expect(screen.queryByRole('link', { name: /^Read: Spotting/ })).toBeNull() // no link to open: no button, as before
  })

  it('type, sort and layout go into the URL with replace and { scroll: false }, never push', async () => {
    await show()
    act(() => { fireEvent.click(screen.getByRole('button', { name: /^Videos/ })) })
    expect(nav.replace).toHaveBeenLastCalledWith('/champion/resources?type=video', { scroll: false })
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Card view' })) })
    expect(nav.replace).toHaveBeenLastCalledWith('/champion/resources?type=video&view=cards', { scroll: false })
    expect(nav.push).not.toHaveBeenCalled()
  })

  it('search waits for typing to pause, then filters by title, category or description', async () => {
    vi.useFakeTimers()
    try {
      await show()
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'toolkits' } })
      act(() => { vi.advanceTimersByTime(400) })
      expect(nav.replace).toHaveBeenLastCalledWith('/champion/resources?q=toolkits', { scroll: false })
      expect(screen.getAllByRole('row').slice(1)).toHaveLength(1)
      expect(screen.getByRole('searchbox').getAttribute('placeholder')).toBe('Search resources by title, topic, or keyword...')
    } finally { vi.useRealTimers() }
  })

  it('card view from the URL; oldest first from the URL', async () => {
    await show('view=cards&sort=oldest')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getAllByRole('listitem').map(li => within(li).getByRole('heading').textContent)).toEqual(['Talking to a young person', 'Safety plan template', 'Spotting the warning signs'])
    expect(screen.getByText('What to look for.')).toBeTruthy()
  })

  it('a failed load shows an error with Try again, not an empty library', async () => {
    nav.search = ''
    render(h(ResourcesList, { rows: [], loadFailed: true }))
    expect(screen.getByRole('alert').textContent).toContain('We couldn’t load the resources')
    expect(screen.queryByText('No resources available yet.')).toBeNull()
    act(() => { fireEvent.click(screen.getByRole('button', { name: /Try again/ })) })
    expect(nav.refresh).toHaveBeenCalled()
  })

  it('the Category menu opens from its right edge from lg up, so it never scrolls the page sideways', async () => {
    await show()
    const wrapper = screen.getByRole('button', { name: /^Category:/ }).parentElement!
    expect(wrapper.className).toContain('lg:[&>[role=listbox]]:left-auto')
    expect(wrapper.className).toContain('lg:[&>[role=listbox]]:right-0')
    // Below lg it still opens rightwards (no unprefixed override).
    expect(wrapper.className).not.toMatch(/(^|\s)\[&>\[role=listbox\]\]:right-0/)
  })

  it('the live messages, and Clear filters when nothing matches', async () => {
    await show('q=zzqx')
    expect(screen.getByText('No resources match your filters.')).toBeTruthy()
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Clear filters' })) })
    expect(nav.replace).toHaveBeenLastCalledWith('/champion/resources', { scroll: false })
    cleanup()
    await show('', [])
    expect(screen.getByText('No resources available yet.')).toBeTruthy()
  })
})
