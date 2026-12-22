// @vitest-environment jsdom
// The shared review queue's theme option (Champion redesign 9): 'hmm' on the
// redesigned Champion page, the old look by default for every other caller.
import { createElement as h } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const list = vi.hoisted(() => ({ props: [] as Record<string, unknown>[] }))
const links = vi.hoisted(() => ({ props: [] as Record<string, unknown>[] }))
const perms = vi.hoisted(() => ({ view: true }))

// A Supabase stand-in with no rows: every query chain resolves to an empty list.
const empty = () => {
  const q: Record<string, unknown> = {}
  for (const m of ['select', 'in', 'neq', 'eq', 'order']) q[m] = () => q
  q.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok)
  return q
}
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) }, from: empty }),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: empty }) }))
vi.mock('@/lib/certifications.server', () => ({ certCan: async (_s: unknown, p: string) => p !== 'certifications.review.view' || perms.view }))
vi.mock('@/components/certifications/self-reported-list', () => ({
  SelfReportedList: (p: Record<string, unknown>) => { list.props.push(p); return null },
}))
vi.mock('next/link', () => ({
  default: ({ href, children, scroll, replace, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean; replace?: boolean }) => {
    links.props.push({ href, scroll, replace })
    return h('a', { href, ...rest }, children)
  },
}))

import { ReviewQueue } from './review-queue'

afterEach(() => { cleanup(); list.props = []; links.props = []; perms.view = true })

describe('ReviewQueue theme', () => {
  it('default: the old look, unchanged for Super Admin and other callers', async () => {
    const { container } = render(await ReviewQueue({ portal: 'super_admin', filter: 'waiting' }))
    expect(list.props[0].theme).toBe('classic')
    expect(screen.getByRole('link', { current: 'page' }).className).toContain('bg-[#022C51]')
    expect(container.querySelector('.bg-white.rounded-2xl')).not.toBeNull()
  })

  it("'hmm': the list and its pop-ups follow light and dark mode; no white box", async () => {
    const { container } = render(await ReviewQueue({ portal: 'champion', filter: 'verified', theme: 'hmm' }))
    expect(list.props[0].theme).toBe('hmm')
    const current = screen.getByRole('link', { current: 'page' })
    expect(current.textContent).toBe('Verified (0)')
    expect(current.className).toContain('bg-hmm-amber-tint')
    // The portal's focus ring on every filter, not only the browser's thin outline.
    for (const a of screen.getAllByRole('link')) expect(a.className).toContain('focus-visible:outline-hmm-focus')
    expect(container.innerHTML).not.toContain('bg-white')
  })

  it("'hmm': a filter changes the address in place and keeps the page where it is; default unchanged", async () => {
    render(await ReviewQueue({ portal: 'champion', filter: 'waiting', theme: 'hmm' }))
    expect(links.props.map(l => [l.replace, l.scroll])).toEqual(Array(4).fill([true, false]))
    cleanup(); links.props = []
    render(await ReviewQueue({ portal: 'super_admin', filter: 'waiting' }))
    expect(links.props.map(l => [l.replace, l.scroll])).toEqual(Array(4).fill([undefined, undefined]))
  })

  it("no permission: the same message, in the theme's colours", async () => {
    perms.view = false
    render(await ReviewQueue({ portal: 'champion', filter: 'waiting', theme: 'hmm' }))
    const msg = screen.getByText('You don’t have permission to review certifications.')
    expect(msg.className).toContain('text-hmm-muted')
    cleanup()
    render(await ReviewQueue({ portal: 'super_admin', filter: 'waiting' }))
    expect(screen.getByText('You don’t have permission to review certifications.').className).toContain('bg-white')
  })
})
