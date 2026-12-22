// The Super Admin and Champion pages change the web address (filters, an open quick view or
// view panel) only through Next's router: router.push / router.replace with
// { scroll: false }, or <Link scroll={false}>. Calling window.history.pushState
// or replaceState directly leaves the router out of step, and the next server
// call from an open side sheet then makes Next fall back to a full page load:
// the Edit sheet turned into the full-page edit view (W8 QA, HMM-337 commit
// a4f9307). Comments may still name the history API; code may not.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join('app', '(dashboard)', 'super-admin')
const CHAMPION_ROOTS = [
  join('app', '(dashboard)', 'champion'),
  ...['champion', 'champion-certifications', 'champion-dashboard', 'champion-gatekeepers', 'champion-profile'].map(d => join('components', d)).filter(d => existsSync(d)),
]
const HISTORY_API = /\bhistory\s*\.\s*(pushState|replaceState)\b/g

// Named exceptions, decided with the user 9 Dec 2026 (HMM-481). The Clubs,
// Champions and Gatekeepers quick views keep history.pushState for `club=`,
// `champion=` and `gatekeeper=`: through the router, each open re-fetched the
// whole list page (about 8 s on Clubs), and Back pressed in that time left the
// page instead of closing the panel. Opening Edit from them did not reload in
// QA (Edit is a Next link, which re-syncs the router). Add nothing here
// without the same kind of evidence.
const ALLOWED = [
  'clubs/club-quick-view.tsx',
  'champions/champion-quick-view.tsx',
  'gatekeepers/gatekeeper-quick-view.tsx',
]
const allowed = (path: string) => ALLOWED.some(f => path.replace(/\\/g, '/').endsWith(`/super-admin/${f}`))

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

/** The source with its comments blanked out (line numbers kept). */
function withoutComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '))
    // A // comment, unless it follows a quote on the line (a URL in a string).
    .replace(/^([^'"`\n]*?)\/\/.*$/gm, '$1')
}

/** Line numbers where the code uses history.pushState / replaceState. */
function historyApiUses(source: string): number[] {
  const code = withoutComments(source)
  return [...code.matchAll(HISTORY_API)].map(m => code.slice(0, m.index).split('\n').length)
}

describe("Super Admin pages change the URL only through Next's router", () => {
  it('finds the pages to check', () => {
    const files = sourceFiles(ROOT).map(f => f.replace(/\\/g, '/'))
    for (const page of ['clubs/club-quick-view.tsx', 'champions/champion-quick-view.tsx', 'gatekeepers/gatekeeper-quick-view.tsx', 'announcements/announcements-list.tsx']) {
      expect(files.some(f => f.endsWith(page))).toBe(true)
    }
  })

  it('never uses window.history.pushState / replaceState (outside the named exceptions)', () => {
    const offending = sourceFiles(ROOT).filter(path => !allowed(path)).flatMap(path =>
      historyApiUses(readFileSync(path, 'utf8')).map(line => `${path}:${line}`),
    )
    expect(offending).toEqual([])
  })

  it('Champion pages too: only the Gatekeeper quick view may (user decision, 22 Dec 2026, HMM-548)', () => {
    // It is a copy of the Super Admin one above and keeps the same way of opening.
    // Its own reload time wasn't measured.
    const files = CHAMPION_ROOTS.flatMap(sourceFiles)
    const using = files.filter(path => historyApiUses(readFileSync(path, 'utf8')).length > 0).map(f => f.replace(/\\/g, '/'))
    expect(files.length).toBeGreaterThan(40)
    expect(using).toEqual(['components/champion-gatekeepers/gatekeeper-quick-view.tsx'])
  })

  it('every named exception still exists', () => {
    const files = sourceFiles(ROOT).map(f => f.replace(/\\/g, '/'))
    for (const f of ALLOWED) expect(files.some(p => p.endsWith(`/super-admin/${f}`)), f).toBe(true)
  })

  it('the check catches the history API in code and ignores comments', () => {
    expect(historyApiUses("window.history.pushState(null, '', url)")).toEqual([1])
    expect(historyApiUses("ok()\n  history.replaceState(null, '', url)")).toEqual([2])
    expect(historyApiUses('window.history\n  .pushState(null, "", url)')).toEqual([1])
    expect(historyApiUses('const push = window.history.pushState')).toEqual([1])
    expect(historyApiUses('// never history.pushState / replaceState directly')).toEqual([])
    expect(historyApiUses('/*\n * set with history.pushState\n */\nrouter.back()')).toEqual([])
    expect(historyApiUses('router.push(href, { scroll: false }) // not history.pushState')).toEqual([])
    expect(historyApiUses('router.replace(href, { scroll: false })')).toEqual([])
  })
})
