import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CLUB_DISTRICTS, MALDIVES, SRI_LANKA_DISTRICTS, normaliseDistrict, provinceOf } from '@/lib/districts'

describe('districts', () => {
  it('has the 25 Sri Lanka districts plus the Maldives, each once', () => {
    expect(SRI_LANKA_DISTRICTS).toHaveLength(25)
    expect(CLUB_DISTRICTS).toHaveLength(26)
    expect(CLUB_DISTRICTS.at(-1)).toBe(MALDIVES)
    expect(new Set(CLUB_DISTRICTS).size).toBe(26)
  })

  it('matches the names the database accepts', () => {
    const sql = readFileSync(join(process.cwd(), 'supabase/migrations/20261201000000_club_district.sql'), 'utf8')
    const allowed = [...sql.matchAll(/'([A-Z][A-Za-z ]+)'/g)].map(m => m[1])
    expect([...allowed].sort()).toEqual([...CLUB_DISTRICTS].sort())
  })

  it('normalises case and spaces, and rejects anything else', () => {
    expect(normaliseDistrict('  nuwara eliya ')).toBe('Nuwara Eliya')
    expect(normaliseDistrict('MALDIVES')).toBe('Maldives')
    expect(normaliseDistrict('Negombo')).toBeNull()
    expect(normaliseDistrict('')).toBeNull()
    expect(normaliseDistrict(null)).toBeNull()
  })
})

describe('provinceOf', () => {
  it('finds each district\'s province, whatever the case', () => {
    expect(provinceOf('Kalutara')).toBe('Western')
    expect(provinceOf('monaragala')).toBe('Uva')
    for (const d of SRI_LANKA_DISTRICTS) expect(provinceOf(d)).toBeTruthy()
  })
  it('has no province for the Maldives or unknown text', () => {
    expect(provinceOf(MALDIVES)).toBeNull()
    expect(provinceOf('Atlantis')).toBeNull()
    expect(provinceOf(null)).toBeNull()
  })
})
