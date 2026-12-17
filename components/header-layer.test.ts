import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// HMM-445: the header's backdrop-blur starts its own layer. Without a z-index the
// page below it (sticky first table column, filters, search boxes) painted over
// the bell's notification list and the account menu.
const src = (file: string) => readFileSync(join(__dirname, file), 'utf8')
const headerClass = (file: string) => {
  const m = src(file).match(/<header className="([^"]+)"/)
  expect(m, 'header element not found').not.toBeNull()
  return m![1].split(/\s+/)
}
const zOf = (classes: string[]) => {
  const z = classes.find(c => /^z-\d+$/.test(c))
  return z ? Number(z.slice(2)) : undefined
}

describe.each(['dashboard-client-layout.tsx', 'champion/champion-shell.tsx'])('top bar layer (HMM-445): %s', file => {
  it('header is positioned with a z-index so its menus cover the page', () => {
    const classes = headerClass(file)
    expect(classes).toContain('relative')
    expect(zOf(classes)).toBeGreaterThan(1) // above ScrollTable's sticky z-[1] column
  })

  it('header stays below the slide-out menu and pop-ups', () => {
    const header = zOf(headerClass(file))!
    const drawer = src('mobile-nav-drawer.tsx')
    const modal = src('modal-overlay.tsx')
    const zs = (s: string) => [...s.matchAll(/\bfixed\b[^"`]*?\bz-(\d+)/g)].map(m => Number(m[1]))
    const overlays = [...zs(drawer), ...zs(modal)]
    expect(overlays.length).toBeGreaterThan(0)
    for (const z of overlays) expect(header).toBeLessThan(z)
  })
})
