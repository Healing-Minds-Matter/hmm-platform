import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { countOf, fetchAllRows, inBatches, listPageWindow, ROW_BATCH } from '@/lib/fetch-all-rows'

// A fake table that, like Supabase, sends back at most `cap` rows per request.
function fakeTable(size: number, cap = ROW_BATCH) {
  const rows = Array.from({ length: size }, (_, i) => ({ id: i }))
  const calls: [number, number][] = []
  const page = (from: number, to: number) => {
    calls.push([from, to])
    const end = Math.min(to + 1, from + cap)
    return Promise.resolve({ data: rows.slice(from, end), error: null })
  }
  return { page, calls }
}

describe('HMM-442: reading every row past the 1,000-row cap', () => {
  it('reads 2,500 rows in batches, each once', async () => {
    const { page, calls } = fakeTable(2500)
    const rows = await fetchAllRows(page)
    expect(rows).toHaveLength(2500)
    expect(new Set(rows.map(r => r.id)).size).toBe(2500)
    expect(calls[0]).toEqual([0, 999])
    expect(calls[1]).toEqual([1000, 1999])
  })

  it('reads exactly 1,000 rows (the old cut-off) and stops', async () => {
    const { page } = fakeTable(1000)
    expect(await fetchAllRows(page)).toHaveLength(1000)
  })

  it('still reads everything if the server cap is lower than ours', async () => {
    const { page } = fakeTable(1234, 500)
    const rows = await fetchAllRows(page)
    expect(rows.map(r => r.id)).toEqual(Array.from({ length: 1234 }, (_, i) => i))
  })

  it('returns nothing for an empty table', async () => {
    const { page } = fakeTable(0)
    expect(await fetchAllRows(page)).toEqual([])
  })

  it('throws on an error instead of returning a short list', async () => {
    const page = () => Promise.resolve({ data: null, error: { message: 'boom' } })
    await expect(fetchAllRows(page)).rejects.toThrow('boom')
  })

  it('splits long id lists so request addresses stay short', () => {
    const ids = Array.from({ length: 450 }, (_, i) => String(i))
    const batches = inBatches(ids)
    expect(batches.map(b => b.length)).toEqual([200, 200, 50])
    expect(batches.flat()).toEqual(ids)
  })

  it('counts: a database count is used, an error throws', () => {
    expect(countOf({ count: 1500, error: null })).toBe(1500)
    expect(countOf({ count: null, error: null })).toBe(0)
    expect(() => countOf({ count: null, error: { message: 'nope' } })).toThrow('nope')
  })
})

describe('HMM-442: list pages have no repeats or gaps', () => {
  // Walk every page and collect which row positions each one shows.
  function walk(pagedTotal: number, pinned: number, pageSize = 10) {
    const first = listPageWindow({ requestedPage: 1, pageSize, pagedTotal, pinned })
    const seen: string[] = []
    for (let p = 1; p <= first.totalPages; p++) {
      const w = listPageWindow({ requestedPage: p, pageSize, pagedTotal, pinned })
      for (let i = 0; i < w.pinnedOnPage; i++) seen.push(`pinned-${i}`)
      if (w.rangeFrom !== null) for (let i = w.rangeFrom; i <= w.rangeTo!; i++) seen.push(`row-${i}`)
      if (w.total > 0) expect(w.showingTo - w.showingFrom + 1).toBe(w.pinnedOnPage + (w.rangeFrom === null ? 0 : w.rangeTo! - w.rangeFrom + 1))
    }
    return { first, seen }
  }

  it.each([[0], [1], [10], [11], [1234]])('%i rows, no pinned row', total => {
    const { first, seen } = walk(total, 0)
    expect(first.total).toBe(total)
    expect(seen).toEqual(Array.from({ length: total }, (_, i) => `row-${i}`))
  })

  it.each([[0], [9], [10], [1234]])('the Champion\'s own row first, then %i Gatekeepers', total => {
    const { first, seen } = walk(total, 1)
    expect(first.total).toBe(total + 1)
    expect(seen).toEqual(['pinned-0', ...Array.from({ length: total }, (_, i) => `row-${i}`)])
  })

  it('page 1 holds the own row and 9 Gatekeepers; page 2 starts at the 10th', () => {
    expect(listPageWindow({ requestedPage: 1, pageSize: 10, pagedTotal: 25, pinned: 1 })).toMatchObject({ pinnedOnPage: 1, rangeFrom: 0, rangeTo: 8, showingFrom: 1, showingTo: 10 })
    expect(listPageWindow({ requestedPage: 2, pageSize: 10, pagedTotal: 25, pinned: 1 })).toMatchObject({ pinnedOnPage: 0, rangeFrom: 9, rangeTo: 18, showingFrom: 11, showingTo: 20 })
  })

  it('a page past the end shows the last page; nothing shows "0 to 0 of 0"', () => {
    expect(listPageWindow({ requestedPage: 99, pageSize: 10, pagedTotal: 25 })).toMatchObject({ page: 3, showingFrom: 21, showingTo: 25 })
    expect(listPageWindow({ requestedPage: 1, pageSize: 10, pagedTotal: 0 })).toMatchObject({ page: 1, totalPages: 1, showingFrom: 0, showingTo: 0, rangeFrom: null })
  })
})

describe('HMM-442: lists and dashboards no longer load every row in one go', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

  it.each([
    'app/(dashboard)/super-admin/gatekeepers/page.tsx',
    'app/(dashboard)/champion/gatekeepers/page.tsx',
  ])('%s: the database counts the list and sends one page', p => {
    const src = read(p)
    expect(src).toContain("{ count: 'exact', head: true }")
    expect(src).toContain('listPageWindow(')
    expect(src).toContain('fetchAllRows')
  })

  it('Super Admin dashboard counts per club in the database', () => {
    const src = read('actions/dashboard.ts')
    expect(src).not.toMatch(/select\('club_id, is_active'\)/)
    expect(src).not.toMatch(/select\('club_id'\)/)
    expect(src).toContain('countOf(')
  })

  it('Champion dashboard counts the 6-month trend in the database', () => {
    const src = read('actions/champion-dashboard.ts')
    expect(src).not.toMatch(/select\('created_at'\)/)
    expect(src).toContain('fetchAllRows')
  })

  it.each([
    'lib/cert-summary.server.ts',
    'components/certifications/certification-figures-card.tsx',
    'app/(dashboard)/super-admin/clubs/[id]/page.tsx',
    // Clubs and Champions now count in the database (HMM-457, club-figures.test.ts).
    // Their list pages still read Champions (and, for the quick view, inactive
    // Gatekeepers and upcoming events) through these loaders, in batches.
    'lib/club-list.server.ts',
    'lib/champion-list.server.ts',
  ])('%s reads rows in batches', p => {
    expect(read(p)).toContain('fetchAllRows')
  })
})
