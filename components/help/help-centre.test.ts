// @vitest-environment jsdom
// Champion Help page (Champion redesign 2): the same manual, search and
// #links as before; answers open and close with buttons; searched words are
// marked; the only new links are "Open <page>" to pages Champions already have.
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHAMPION_MANUAL } from '@/lib/help/manual-champion'
import { searchManual } from '@/lib/help/topics'
import { HelpCentre } from './help-centre'
import { answerAnchor, hashTarget, highlightParts, sectionPage } from './help-view'

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h('a', { href, ...rest }, children) }))

// jsdom doesn't lay pages out, so it has no scrollIntoView (the page scrolls to the first match).
Element.prototype.scrollIntoView = () => {}

const { sections } = CHAMPION_MANUAL
const hits = (text: string, q: string) => highlightParts(text, q).filter(p => p.hit).map(p => p.text)
const answers = () => screen.getAllByRole('button').filter(b => b.hasAttribute('aria-expanded'))
const open = () => answers().filter(b => b.getAttribute('aria-expanded') === 'true')
const show = (hash = '') => { window.history.replaceState(null, '', `/champion/help${hash}`); return render(h(HelpCentre, { manual: CHAMPION_MANUAL, supportEmail: 'support@example.com' })) }
const type = (q: string) => act(() => { fireEvent.change(screen.getByLabelText('Search help'), { target: { value: q } }) })

// Back to the page's own address: a link's jump can land after the test ends, and must stay a #change.
afterEach(() => { cleanup(); window.history.replaceState(null, '', '/champion/help') })

describe('helpers', () => {
  it('marks every searched word, whatever its case, and keeps the text unchanged', () => {
    const text = 'Change password: choose a new Password.'
    expect(hits(text, 'PASSWORD change')).toEqual(['Change', 'password', 'Password'])
    expect(highlightParts(text, 'PASSWORD change').map(p => p.text).join('')).toBe(text)
    expect(highlightParts('Events', '  ')).toEqual([{ text: 'Events', hit: false }])
    expect(hits('anything', '.*')).toEqual([])
    expect(hits('passwords', 'pass passwords')).toEqual(['passwords'])
  })

  it('reads #<section> (the ? icon) and #<section>-<answer> (as before); ignores anything else', () => {
    const s = sections[2], a = s.articles[0]
    expect(hashTarget(sections, `#${s.id}`)).toEqual({ section: s.id, answer: null })
    expect(hashTarget(sections, `#${answerAnchor(s.id, a.id)}`)).toEqual({ section: s.id, answer: a.id })
    expect(hashTarget(sections, '#nope')).toBeNull()
    expect(hashTarget(sections, '')).toBeNull()
    expect(hashTarget(sections, '#%E0%A4%A')).toBeNull()
  })

  it('"Open <page>" for every section with its own page, named as in the sidebar; none for signing in', () => {
    expect(sections.map(s => sectionPage(s)?.name ?? null)).toEqual([null, 'Dashboard', 'Gatekeepers', 'Certifications', 'Events', 'Announcements', 'Resources'])
    for (const s of sections) if (sectionPage(s)) expect(sectionPage(s)!.href).toBe(s.paths[0])
  })
})

describe('the page', () => {
  it('shows every section and answer, closed, with the same topics and support card', () => {
    show()
    expect(screen.getByRole('heading', { level: 1, name: 'Help' })).toBeTruthy()
    expect(answers()).toHaveLength(sections.reduce((n, s) => n + s.articles.length, 0))
    expect(open()).toHaveLength(0)
    const topics = screen.getByRole('navigation', { name: 'Help topics' })
    expect([...topics.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(sections.map(s => `#${s.id}`))
    expect(screen.getByText('Still need help?')).toBeTruthy()
    expect(screen.getByText('support@example.com')).toBeTruthy()
  })

  it('links only to its own sections and to pages Champions already have', () => {
    const { container } = show()
    const pages = new Set(sections.map(s => s.paths[0]))
    for (const a of container.querySelectorAll('a')) {
      const href = a.getAttribute('href')!
      expect(href.startsWith('#') || pages.has(href), href).toBe(true)
    }
  })

  it('an answer opens and closes with its button (aria-expanded), and its text is hidden when closed', () => {
    show()
    const first = answers()[0]
    const panel = document.getElementById(first.getAttribute('aria-controls')!)!
    expect(panel.hidden).toBe(true)
    act(() => { fireEvent.click(first) })
    expect(first.getAttribute('aria-expanded')).toBe('true')
    expect(panel.hidden).toBe(false)
    act(() => { fireEvent.click(first) })
    expect(first.getAttribute('aria-expanded')).toBe('false')
    expect(first.tagName).toBe('BUTTON') // Enter and Space work as on any button
  })

  it('arriving from the ? icon (#section) highlights the topic and opens that section’s first answer', () => {
    show('#gatekeepers')
    expect(screen.getByRole('link', { current: 'location' }).getAttribute('href')).toBe('#gatekeepers')
    const gk = sections.find(s => s.id === 'gatekeepers')!
    expect(open().map(b => b.closest('[id]')!.id)).toEqual([answerAnchor('gatekeepers', gk.articles[0].id)])
  })

  it('a search shows only matches, opens them all, marks the words and says what it shows', () => {
    show()
    type('password')
    const found = searchManual(CHAMPION_MANUAL, 'password').flatMap(s => s.articles)
    expect(found.length).toBeGreaterThan(0)
    expect(answers().map(b => b.textContent)).toEqual(found.map(a => a.title))
    expect(open()).toHaveLength(answers().length)
    expect([...document.querySelectorAll('mark')].every(m => m.textContent!.toLowerCase() === 'password')).toBe(true)
    expect(document.querySelectorAll('mark').length).toBeGreaterThan(0)
    expect(document.body.textContent).toContain('Showing results for “password”.')
  })

  it('a search with no match says so in the live words', () => {
    show()
    type('zzqx')
    expect(answers()).toHaveLength(0)
    expect(document.body.textContent).toContain('No help topics match “zzqx”.')
    expect(document.body.textContent).toContain('Try other words, or contact support.')
  })

  it('picking a topic while searching clears the search, so the section is there to jump to', () => {
    show()
    type('zzqx')
    act(() => { fireEvent.click(screen.getByRole('navigation', { name: 'Help topics' }).querySelector('a[href="#events"]')!) })
    expect((screen.getByLabelText('Search help') as HTMLInputElement).value).toBe('')
    expect(document.getElementById('events')).toBeTruthy()
  })
})

describe('wording (kept as before)', () => {
  it('keeps the live sentences', () => {
    const src = readFileSync('components/help/help-centre.tsx', 'utf8')
    for (const s of [
      'Search help', 'e.g. reset password', 'Help topics', 'Still need help?', 'Email the HMM support team:',
      'Contact your HMM administrator. (A support email hasn’t been set up yet.)', 'Copied.', 'Couldn’t copy. Select the address instead.',
      'Showing results for “${query}”.', 'No help topics match “${query}”', 'Try other words, or contact support.',
      ': how to do the main tasks in the portal. Search, or pick a topic.',
    ]) expect(src, s).toContain(s)
  })
})
