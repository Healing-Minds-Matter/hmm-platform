// HMM-546: in dark mode the browser's own controls (scrollbars, radio buttons,
// date pickers) follow the theme in the page content too, not only in the side
// menu and top bar. Both portal frames use the same content area (.hmm-main).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('app/globals.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')
/** The selectors that set this color-scheme. */
const selectors = (scheme: string) =>
  [...css.matchAll(new RegExp(`([^{}]+)\\{[^{}]*color-scheme: ${scheme};[^{}]*\\}`, 'g'))]
    .flatMap(m => m[1].split(',').map(s => s.trim()))

describe('native controls follow the dark theme', () => {
  it('covers the frame, and the content area of redesigned pages', () => {
    expect(selectors('dark')).toContain(':root.hmm-dark .hmm-chrome')
    expect(selectors('dark')).toContain(':root.hmm-dark .hmm-main:has([data-hmm-page])')
  })

  it('leaves light mode, and pages without the new look, as they are', () => {
    expect(selectors('dark').every(s => s.startsWith(':root.hmm-dark '))).toBe(true)
    expect(selectors('dark')).not.toContain(':root.hmm-dark .hmm-main')
  })

  it('both portals put their pages in that content area', () => {
    for (const frame of ['components/champion/champion-shell.tsx', 'components/dashboard-client-layout.tsx']) {
      expect(readFileSync(frame, 'utf8'), frame).toMatch(/<main [^>]*className="hmm-main /)
    }
  })
})
