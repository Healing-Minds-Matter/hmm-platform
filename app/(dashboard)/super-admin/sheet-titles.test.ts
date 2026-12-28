import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

// HMM-508: a Super Admin sheet (an intercepted route under @modal) must name
// itself in the browser tab, like its full page; otherwise a dynamic sheet
// (Edit, Reactivate…) falls back to the root title "HMM Platform".
const ROOT = 'app/(dashboard)/super-admin'

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? pages(p) : name === 'page.tsx' ? [p] : []
  })
}

// Sheet routes only: "(.)…" folders. The slot's default page and catch-alls render nothing.
const SHEETS = pages(ROOT).filter(p => p.includes(`${sep}@modal${sep}(.)`))

describe('Super Admin sheets set a tab title (HMM-508)', () => {
  it('finds the sheets', () => {
    expect(SHEETS.length).toBeGreaterThan(20)
  })

  it.each(SHEETS)('%s', file => {
    const src = readFileSync(file, 'utf8')
    expect(src).toMatch(/export const metadata = \{ title: '[^']+ — HMM Super Admin' \}/)
    // A client page can't export metadata, and a React <title> there loses to
    // the parent page's title when the sheet opens, so sheet pages stay server pages.
    expect(src).not.toMatch(/^'use client'/)
  })
})
