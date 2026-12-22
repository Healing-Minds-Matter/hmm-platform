// Fix T: a loading state shows straight away between Super Admin / Champion
// pages, and pop-up (@modal) routes never get the full-page loader.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PageLoading } from '@/components/page-loading'
import { ChampionPageLoading } from '@/components/champion/champion-page-loading'
import SuperAdminLoading from '@/app/(dashboard)/super-admin/loading'
import ChampionLoading from '@/app/(dashboard)/champion/loading'

const DASHBOARD = path.join(process.cwd(), 'app', '(dashboard)')
const AREAS = ['super-admin', 'champion']

function subfolders(dir: string): string[] {
  return readdirSync(dir).filter(n => statSync(path.join(dir, n)).isDirectory())
}

// Every folder below `dir` (not `dir` itself).
function allFoldersUnder(dir: string): string[] {
  return subfolders(dir).flatMap(n => {
    const full = path.join(dir, n)
    return [full, ...allFoldersUnder(full)]
  })
}

describe('PageLoading', () => {
  const html = renderToStaticMarkup(createElement(PageLoading))

  it('is announced to screen readers as a status (not held back by aria-busy)', () => {
    expect(html).toContain('role="status"')
    // No aria-busy: it makes screen readers hold the message, and this element
    // is removed before aria-busy would ever be cleared.
    expect(html).not.toContain('aria-busy')
    expect(html).toContain('aria-live="polite"')
    expect(html).toMatch(/<span class="sr-only">Loading page…<\/span>/)
  })

  it('hides the grey placeholder blocks from screen readers', () => {
    expect(html.match(/aria-hidden="true"/g)?.length).toBe(2)
  })

  it('only pulses when the user allows motion', () => {
    expect(html).toContain('motion-safe:animate-pulse')
    expect(html).not.toMatch(/(^|[\s"])animate-pulse/)
  })

  it('uses the same padding as the dashboard pages, so nothing jumps', () => {
    expect(html).toContain('p-8')
  })
})

describe('ChampionPageLoading', () => {
  const html = renderToStaticMarkup(createElement(ChampionPageLoading))

  it('is announced to screen readers as a status (not held back by aria-busy)', () => {
    expect(html).toContain('role="status"')
    expect(html).not.toContain('aria-busy')
    expect(html).toContain('aria-live="polite"')
    expect(html).toMatch(/<span class="sr-only">Loading page…<\/span>/)
  })

  it('hides the placeholder blocks from screen readers', () => {
    expect(html.match(/aria-hidden="true"/g)?.length).toBe(1)
  })

  it('only fades when the user allows motion (champion-theme.css)', () => {
    expect(html).toContain('hmm-skeleton')
    const css = readFileSync('app/champion-theme.css', 'utf8')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^}]*\.hmm-skeleton \{ animation: none; \}/)
  })

  it('is a redesigned page, so the portal background shows through', () => {
    expect(html).toContain('data-hmm-page')
  })
})

describe('loading.tsx placement', () => {
  // Super Admin: PageLoading. Champion: the Champion design's placeholder
  // (portal redesign, step 3).
  it.each(AREAS)('%s has a loading.tsx that renders its loading placeholder', area => {
    expect(existsSync(path.join(DASHBOARD, area, 'loading.tsx'))).toBe(true)
    const Loading = area === 'super-admin' ? SuperAdminLoading : ChampionLoading
    const Expected = area === 'super-admin' ? PageLoading : ChampionPageLoading
    expect(renderToStaticMarkup(createElement(Loading))).toBe(
      renderToStaticMarkup(createElement(Expected)),
    )
  })

  it('no loading.tsx inside an @modal slot or a folder that holds one (pop-ups would flash the full-page loader)', () => {
    const offenders = AREAS.flatMap(area => allFoldersUnder(path.join(DASHBOARD, area)))
      .filter(dir => {
        const inModal = dir.split(path.sep).some(p => p.startsWith('@'))
        const holdsModal = subfolders(dir).some(n => n.startsWith('@'))
        return (inModal || holdsModal) && existsSync(path.join(dir, 'loading.tsx'))
      })
      .map(dir => path.relative(DASHBOARD, dir))
    expect(offenders).toEqual([])
  })

  it('the areas themselves have no @modal slot (so their loading.tsx never wraps a pop-up)', () => {
    for (const area of AREAS) {
      expect(subfolders(path.join(DASHBOARD, area)).filter(n => n.startsWith('@'))).toEqual([])
    }
  })
})
