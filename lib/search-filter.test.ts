// HMM-463: search text is plain text in combined (.or) searches.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { escapeLike, orIlikeContains, quoteFilterValue } from './search-filter'

describe('escapeLike', () => {
  it('escapes LIKE wildcards and the escape character', () => {
    expect(escapeLike('50%_off\\now')).toBe('50\\%\\_off\\\\now')
  })
  it('leaves ordinary text alone', () => {
    expect(escapeLike('Youth Camp 2026')).toBe('Youth Camp 2026')
  })
})

describe('quoteFilterValue', () => {
  it('wraps in double quotes and escapes quotes and backslashes', () => {
    expect(quoteFilterValue('a"b\\c')).toBe('"a\\"b\\\\c"')
  })
})

describe('orIlikeContains', () => {
  it('returns null for empty or blank text', () => {
    expect(orIlikeContains(['title'], '')).toBeNull()
    expect(orIlikeContains(['title'], '   ')).toBeNull()
    expect(orIlikeContains(['title'], null)).toBeNull()
    expect(orIlikeContains([], 'camp')).toBeNull()
  })

  it('builds one quoted ilike condition per column', () => {
    expect(orIlikeContains(['title', 'venue'], ' camp ')).toBe('title.ilike."%camp%",venue.ilike."%camp%"')
  })

  it('keeps commas, full stops, colons and brackets inside the quoted value', () => {
    const filter = orIlikeContains(['title', 'venue'], 'a,b).or(id.eq.1')!
    expect(filter).toBe('title.ilike."%a,b).or(id.eq.1%",venue.ilike."%a,b).or(id.eq.1%"')
    // Exactly one condition per column: nothing typed added a condition.
    const outsideQuotes = filter.replace(/"(?:[^"\\]|\\.)*"/g, '""')
    expect(outsideQuotes).toBe('title.ilike."",venue.ilike.""')
  })

  it('cannot close the quotes early', () => {
    const filter = orIlikeContains(['title'], 'x",id.eq.1,title.ilike."y')!
    const outsideQuotes = filter.replace(/"(?:[^"\\]|\\.)*"/g, '""')
    expect(outsideQuotes).toBe('title.ilike.""')
  })

  it('makes % and _ match themselves', () => {
    expect(orIlikeContains(['title'], '100%')).toBe('title.ilike."%100\\\\%%"')
  })
})

// Guard: no search page puts the raw query text into an .or() filter again.
describe('search pages use the safe helper', () => {
  const pages = [
    'app/(dashboard)/super-admin/events/page.tsx',
    'app/(dashboard)/champion/events/page.tsx',
    // The Super Admin Gatekeepers page and its CSV export share these filters (HMM-164).
    'lib/super-admin-lists.server.ts',
    'app/(dashboard)/champion/gatekeepers/page.tsx',
  ]
  for (const page of pages) {
    it(page, () => {
      const src = readFileSync(join(process.cwd(), page), 'utf8')
      expect(src).not.toMatch(/ilike\.%\$\{/)
      expect(src).toContain('orIlikeContains(')
    })
  }

  it('the Super Admin Gatekeepers page and export use the shared filters', () => {
    for (const p of ['app/(dashboard)/super-admin/gatekeepers/page.tsx', 'actions/exports.ts']) {
      const src = readFileSync(join(process.cwd(), p), 'utf8')
      expect(src).not.toMatch(/ilike\.%\$\{/)
      expect(src).toContain('applyGatekeeperFilters(')
    }
  })
})
