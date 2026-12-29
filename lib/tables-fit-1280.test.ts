// HMM-556 / HMM-540: at 1280px (sidebar open) the row buttons must show without
// scrolling the table sideways.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const read = (p: string) => readFileSync(p, 'utf8')

describe('Super Admin tables fit at 1280px', () => {
  it('Champions list: name and club cells can shrink (minmax(0,1fr)), not set the column width', () => {
    const src = read('app/(dashboard)/super-admin/champions/champions-list.tsx')
    expect(src).toContain('min-w-[200px] max-w-[300px]')
    expect(src).toContain('grid min-w-[140px] max-w-[240px] grid-cols-[minmax(0,1fr)]')
    expect(src).toContain('grid min-w-0 grid-cols-[minmax(0,1fr)]')
    expect(src).not.toContain('min-w-[160px] max-w-[240px] flex-col')
  })

  it('Certification types: the name cell can shrink', () => {
    const src = read('app/(dashboard)/super-admin/certifications/types-list.tsx')
    expect(src).toContain('min-w-[180px] max-w-[320px]')
    expect(src).toContain('grid min-w-0 grid-cols-[minmax(0,1fr)]')
  })

  it('Gatekeeper page: one column below 1440px, as on the Champion page', () => {
    const src = read('app/(dashboard)/super-admin/gatekeepers/[id]/page.tsx')
    expect(src).toContain('min-[1440px]:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]')
    expect(src).not.toContain('lg:grid-cols-[minmax(280px,320px)_minmax(0,1fr)]')
  })
})
