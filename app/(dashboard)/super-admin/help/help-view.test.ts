import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SUPER_ADMIN_MANUAL } from '@/lib/help/manual-super-admin'
import { searchManual } from '@/lib/help/topics'
import { answerCount, highlightParts, sectionFromHash, sectionPage } from './help-view'

const { sections } = SUPER_ADMIN_MANUAL
const hits = (text: string, q: string) => highlightParts(text, q).filter(p => p.hit).map(p => p.text)

describe('highlightParts', () => {
  it('marks every searched word, whatever its case, and keeps the text unchanged', () => {
    const text = 'Change password: choose a new Password.'
    expect(hits(text, 'PASSWORD change')).toEqual(['Change', 'password', 'Password'])
    expect(highlightParts(text, 'PASSWORD change').map(p => p.text).join('')).toBe(text)
  })
  it('marks nothing for an empty search or no match', () => {
    expect(highlightParts('Clubs', '  ')).toEqual([{ text: 'Clubs', hit: false }])
    expect(hits('Clubs', 'event')).toEqual([])
  })
  it('treats symbols as plain text', () => {
    expect(hits('Create Club & Activate (now)', '& (now)')).toEqual(['&', '(now)'])
    expect(hits('anything', '.*')).toEqual([])
  })
  it('marks the longer word when one search word is inside another', () => {
    expect(hits('passwords', 'pass passwords')).toEqual(['passwords'])
  })
})

describe('answerCount', () => {
  it('counts the answers found', () => {
    expect(answerCount([])).toBe('No answers')
    expect(answerCount(searchManual(SUPER_ADMIN_MANUAL, 'category deactivate'))).toBe('1 answer')
    expect(answerCount(sections)).toBe(`${sections.reduce((n, s) => n + s.articles.length, 0)} answers`)
  })
})

describe('searching the manual', () => {
  it('"password" finds only answers that mention it', () => {
    const found = searchManual(SUPER_ADMIN_MANUAL, 'password').flatMap(s => s.articles)
    expect(found.length).toBeGreaterThan(3)
    expect(found.filter(a => !/password/i.test(JSON.stringify(a))).map(a => a.id)).toEqual([])
  })
})

describe('section links', () => {
  it('every "Open …" link goes to a page that exists', () => {
    for (const s of sections) {
      const href = sectionPage(s)
      if (href) expect(existsSync(`app/(dashboard)${href}/page.tsx`), href).toBe(true)
    }
    expect(sections.filter(s => !sectionPage(s)).map(s => s.id)).toEqual(['getting-started'])
  })
  it('reads the section from the hash and ignores unknown or broken ones', () => {
    expect(sectionFromHash(sections, '#clubs')).toBe('clubs')
    expect(sectionFromHash(sections, '#getting-started')).toBe('getting-started')
    expect(sectionFromHash(sections, '')).toBeNull()
    expect(sectionFromHash(sections, '#nope')).toBeNull()
    expect(sectionFromHash(sections, '#%E0%A4%A')).toBeNull()
  })
})
