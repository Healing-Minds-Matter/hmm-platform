// @vitest-environment jsdom
// Champion Certifications, Reviews (Champion redesign 9): the redesigned
// header, key figures and tab bar around the shared review list, which is
// used unchanged (same filters, rows, Verify / Remove boxes and permissions).
import { readFileSync } from 'node:fs'
import { createElement as h, type ReactElement } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h('a', { href, ...rest }, children) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))

const data = vi.hoisted(() => ({ value: { types: null as unknown, waiting: 2 as number | null, club: null as unknown } }))
vi.mock('../types-data', () => ({ loadChampionTypes: async () => data.value }))
// The shared list is not under test here: record what it is given.
const queue = vi.hoisted(() => ({ props: [] as unknown[] }))
vi.mock('@/components/certifications/review-queue', () => ({
  ReviewQueue: (p: unknown) => { queue.props.push(p); return h('div', { 'data-testid': 'shared-queue' }) },
}))

const FILE = 'app/(dashboard)/champion/certifications/reviews/page.tsx'
let Page: (p: { searchParams: Promise<{ show?: string }> }) => Promise<ReactElement>
beforeAll(async () => { Page = (await import('./page')).default as never }, 60_000)
afterEach(() => { cleanup(); queue.props = [] })

const show = async (sp: { show?: string } = {}) => render(await Page({ searchParams: Promise.resolve(sp) }))

describe('Reviews page', () => {
  it('the redesigned header, the Waiting for review figure and the tabs with counts; Reviews is the current tab', async () => {
    data.value = { types: [{ id: 'a', status: 'active' }, { id: 'b', status: 'retired' }], waiting: 2, club: null }
    await show()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Certifications')
    expect(screen.getByText('Review certifications your Gatekeepers have added themselves. Verified ones still don’t count as official certificates.')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Key figures' })).getByText('Waiting for review')).toBeTruthy()
    // Already on the Reviews page: no "Review now" link, even with 2 waiting (as in the prototype).
    expect(screen.queryByRole('link', { name: /Review now/ })).toBeNull()
    const tabs = screen.getByRole('navigation', { name: 'Certifications' })
    expect(within(tabs).getByRole('link', { name: /Certification types 2/ }).getAttribute('href')).toBe('/champion/certifications')
    const reviews = within(tabs).getByRole('link', { name: /Reviews 2 waiting for review/ })
    expect([reviews.getAttribute('href'), reviews.getAttribute('aria-current')]).toEqual(['/champion/certifications/reviews', 'page'])
  })

  it('the shared review list in the redesign look: Champion portal, theme hmm and the filter from the address', async () => {
    await show({ show: 'removed' })
    expect(screen.getByTestId('shared-queue')).toBeTruthy()
    expect(queue.props).toEqual([{ portal: 'champion', filter: 'removed', theme: 'hmm' }])
    cleanup(); queue.props = []
    await show({ show: 'nonsense' })
    expect(queue.props).toEqual([{ portal: 'champion', filter: 'waiting', theme: 'hmm' }])
  })

  it('as before, the Reviews tab stays here without the review permission (the shared list says why)', async () => {
    data.value = { types: null, waiting: null, club: null }
    await show()
    expect(screen.getByRole('link', { name: /^Reviews/ }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByText('Waiting for review')).toBeNull()
  })

  it('no admin client, service key, Super Admin code or shared-list copy in the page', () => {
    const src = readFileSync(FILE, 'utf8')
    expect(src).not.toMatch(/createAdminClient|SERVICE_ROLE|SERVICE_KEY|super-admin|SelfReportedList/)
    expect(src).toMatch(/from '@\/components\/certifications\/review-queue'/)
    // The shared pop-ups are fixed-position: no backdrop-filter / transform box around them.
    expect(src).not.toMatch(/className="[^"]*\bhmm-(card|rise)\b/)
  })
})
