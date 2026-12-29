import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// HMM-446: on a real Android phone the New certification type pop-up opened
// about twice as wide as the screen, and the certification types table hid
// its View / Edit buttons past the right edge.
const root = join(__dirname, '..')
const src = (file: string) => readFileSync(join(root, file), 'utf8')

describe('pop-up card cannot grow past the screen (HMM-446)', () => {
  it('ModalOverlay card is w-full with min-w-0', () => {
    // The card's className picks one of two strings (sheet or centred pop-up);
    // both must keep w-full and min-w-0.
    const m = src('components/modal-overlay.tsx').match(/ref=\{cardRef\}[\s\S]*?className=(\{[\s\S]*?\}|"[^"]+")\s*\n\s*style=/)
    expect(m, 'card element not found').not.toBeNull()
    const variants = [...m![1].matchAll(/['"]([^'"]+)['"]/g)].map(v => v[1]).filter(v => v !== 'sheet')
    expect(variants.length).toBeGreaterThan(0)
    for (const v of variants) {
      const classes = v.split(/\s+/)
      expect(classes).toContain('w-full')
      expect(classes).toContain('min-w-0')
    }
  })

  it('every date box in the certification type form can shrink', () => {
    const form = src('app/(dashboard)/super-admin/certifications/type-form.tsx')
    const dates = [...form.matchAll(/<input\b[\s\S]*?\/>/g)].map(m => m[0]).filter(tag => tag.includes('type="date"'))
    expect(dates.length).toBe(3)
    for (const tag of dates) expect(tag).toMatch(/className=\{`[^`]*\bmin-w-0\b/)
  })
})

describe('certification types table keeps View / Edit in view on phones (HMM-446)', () => {
  const table = src('components/certifications/types-table.tsx')
  const pin = table.match(/const pinRight = '([^']+)'/)

  it('pins the actions column on the right below 1024px only', () => {
    expect(pin, 'pinRight not found').not.toBeNull()
    const classes = pin![1].split(/\s+/)
    for (const c of ['max-lg:sticky', 'max-lg:right-0']) expect(classes).toContain(c)
    for (const c of classes) expect(c.startsWith('max-lg:')).toBe(true) // desktop unchanged
  })

  it('eye and pencil buttons cannot be squeezed to nothing when the columns are crowded', () => {
    // Real phone, 3 Dec: with long status badges and dates the table squeezed
    // the last column and the icons shrank until they could not be seen.
    const imgs = [...table.matchAll(/<img [^>]*\/>/g)].map(m => m[0])
    expect(imgs.length).toBe(2)
    for (const tag of imgs) expect(tag).toMatch(/className="[^"]*\bshrink-0\b/)
    const links = [...table.matchAll(/<Link [^>]*aria-label=\{`(?:View|Edit)[^>]*>/g)].map(m => m[0])
    expect(links.length).toBe(2)
    for (const tag of links) expect(tag).toMatch(/className="[^"]*\bshrink-0\b/)
  })

  it('pinned header and cells have a solid background so scrolled cells hide behind them', () => {
    expect(table).toMatch(/<th className=\{`[^`]*\$\{pinRight\}[^`]*max-lg:bg-\[/)
    expect(table).toMatch(/<td className=\{`[^`]*\$\{pinRight\}[^`]*max-lg:bg-white/)
  })
})
