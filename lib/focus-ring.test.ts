// Tailwind v4: focus:outline-none sets the outline style to none and
// focus-visible:outline-<n> only sets the width, so a ring needs its own
// focus-visible:outline-solid to show (WCAG 2.4.7, HMM-486).
// peer-focus-visible is not matched: it styles a sibling that never gets
// outline-none, so its ring already shows.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOTS = ['app', 'components']
const WIDTH = /(?<![\w-])focus-visible:outline-\d/
const SOLID = /(?<![\w-])focus-visible:outline-solid(?![\w-])/
const STRING = /'[^'\n]*'|"[^"\n]*"|`[^`]*`/g

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

/** Class strings that set a focus ring width but not its style. */
function missingSolid(src: string): string[] {
  // Line by line too, so an apostrophe in a comment or JSX text can't hide a string.
  const strings = [...(src.match(STRING) ?? []), ...src.split('\n').flatMap(l => l.match(/"[^"]*"/g) ?? [])]
  return [...new Set(strings.filter(s => WIDTH.test(s) && !SOLID.test(s)))]
}

describe('keyboard focus ring', () => {
  it('every focus-visible outline width comes with outline-solid', () => {
    const offending = ROOTS.flatMap(sourceFiles).flatMap(path =>
      missingSolid(readFileSync(path, 'utf8')).map(cls => ({ path, cls })),
    )
    expect(offending).toEqual([])
  })

  it('the check catches a missing outline-solid and accepts a present one', () => {
    expect(missingSolid('<a className="focus:outline-none focus-visible:outline-2">')).toHaveLength(1)
    expect(missingSolid("const A = 'focus-visible:outline-2 peer-focus-visible:outline-solid'")).toHaveLength(1)
    expect(missingSolid('<a className="focus-visible:outline-solid focus-visible:outline-2">')).toEqual([])
    expect(missingSolid('<span className="peer-focus-visible:outline-2">')).toEqual([])
  })

  it('account menu items and notification links have a ring', () => {
    const menu = readFileSync('components/dashboard-client-layout.tsx', 'utf8').match(/const MENU_ITEM =\s*'([^']*)'/)?.[1]
    const link = readFileSync('components/notification-bell.tsx', 'utf8').match(/<Link href=\{n\.href\}[^>]*>[^"]*className="([^"]*)"/)?.[1]
    for (const cls of [menu, link]) expect(cls).toMatch(WIDTH)
  })
})
