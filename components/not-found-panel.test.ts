// @vitest-environment jsdom
import { createElement as h } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { NotFoundPanel } from '@/components/not-found-panel'
import SuperAdminNotFound from '@/app/(dashboard)/super-admin/not-found'
import ChampionNotFound from '@/app/(dashboard)/champion/not-found'

afterEach(cleanup)

// HMM-555: a readable "Page not found" in the HMM look, with a way back.
describe('Page not found (HMM-555)', () => {
  it('has a heading, a plain explanation and a link back', () => {
    render(h(NotFoundPanel, { homeHref: '/x', homeLabel: 'Back' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy()
    expect(screen.getByText(/doesn’t exist, or you don’t have access/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/x')
  })

  it('uses the theme colours, so it reads in light and dark', () => {
    const { container } = render(h(NotFoundPanel, { homeHref: '/x', homeLabel: 'Back' }))
    expect(container.querySelector('h1')!.className).toContain('text-hmm-ink')
    expect(container.querySelector('section')!.className).toContain('hmm-card')
  })

  it.each([
    ['Super Admin', SuperAdminNotFound, '/super-admin'],
    ['Champion', ChampionNotFound, '/champion'],
  ])('%s: the link goes to their own dashboard', (_name, Page, href) => {
    render(h(Page))
    expect(screen.getByRole('link', { name: 'Back to the dashboard' }).getAttribute('href')).toBe(href)
  })

  it('names the page in the browser tab', async () => {
    const sa = await import('@/app/(dashboard)/super-admin/[...missing]/page')
    const ch = await import('@/app/(dashboard)/champion/[...missing]/page')
    expect(sa.metadata.title).toBe('Page not found — HMM Super Admin')
    expect(ch.metadata.title).toBe('Page not found — HMM Champion')
  })
})
