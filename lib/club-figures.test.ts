import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { certifiedPct, loadClubFigures } from '@/lib/club-figures'

function fakeDb(result: { data: unknown; error: { message: string } | null }) {
  const calls: { fn: string; args: unknown }[] = []
  return {
    calls,
    rpc: (fn: 'club_list_figures', args: { p_club_ids: string[] }) => {
      calls.push({ fn, args })
      return Promise.resolve(result)
    },
  }
}

describe('HMM-457: club counts come from the database', () => {
  it('asks once, for just the clubs on the page', async () => {
    const db = fakeDb({ data: [], error: null })
    await loadClubFigures(db, ['a', 'b'])
    expect(db.calls).toEqual([{ fn: 'club_list_figures', args: { p_club_ids: ['a', 'b'] } }])
  })

  it('makes no call when the page has no clubs', async () => {
    const db = fakeDb({ data: [], error: null })
    expect((await loadClubFigures(db, [])).size).toBe(0)
    expect(db.calls).toHaveLength(0)
  })

  it('reads the counts per club, past 1,000 and when sent as text', async () => {
    const db = fakeDb({
      data: [
        { club_id: 'a', gatekeepers: 2400, people: 2403, certified: 1201 },
        { club_id: 'b', gatekeepers: '7', people: '9', certified: '0' },
      ],
      error: null,
    })
    const figures = await loadClubFigures(db, ['a', 'b', 'c'])
    expect(figures.get('a')).toEqual({ gatekeepers: 2400, people: 2403, certified: 1201 })
    expect(figures.get('b')).toEqual({ gatekeepers: 7, people: 9, certified: 0 })
    // A club with no active members isn't returned; the pages show 0 / no %.
    expect(figures.get('c')).toBeUndefined()
  })

  it('throws instead of showing 0 when the database refuses', async () => {
    const db = fakeDb({ data: null, error: { message: 'permission denied' } })
    await expect(loadClubFigures(db, ['a'])).rejects.toThrow(/permission denied/)
  })

  it('certified % is rounded, and empty when nobody is counted', () => {
    expect(certifiedPct({ gatekeepers: 2, people: 3, certified: 2 })).toBe(67)
    expect(certifiedPct({ gatekeepers: 0, people: 0, certified: 0 })).toBeNull()
    expect(certifiedPct(undefined)).toBeNull()
  })
})

describe('HMM-457: Clubs and Champions pages load no rows just to count', () => {
  const read = (page: string) => readFileSync(join(process.cwd(), 'app/(dashboard)/super-admin', page, 'page.tsx'), 'utf8')

  it('Clubs: no batch loading, no reading every certificate', () => {
    const src = read('clubs')
    expect(src).not.toMatch(/fetchAllRows|loadCertSummary/)
    expect(src).toMatch(/loadClubFigures\(supabase, clubIds\)/)
  })

  it('Champions: no batch loading; certificates read only for Champions', () => {
    const src = read('champions')
    expect(src).not.toMatch(/fetchAllRows|loadCertSummary\(supabase\)/)
    expect(src).toMatch(/loadClubFigures\(supabase, clubIds\)/)
  })
})
