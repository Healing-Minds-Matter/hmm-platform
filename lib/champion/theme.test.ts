// The Champion colours must match the prototype in both themes, and must not
// leak into the Super Admin portal.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const globals = readFileSync('app/globals.css', 'utf8')
const champion = readFileSync('app/champion-theme.css', 'utf8')
const prototype = readFileSync('Design/champion-portal-v2/pages/dashboard.html', 'utf8')

const clean = (v: string) => v.toLowerCase().replace(/\s+/g, '').replace(/(^|[(,])0\./g, '$1.')

/** Every `--name: value` inside blocks whose selector matches; later ones win, as in CSS. */
function tokens(css: string, selector: RegExp): Map<string, string> {
  const found = new Map<string, string>()
  for (const [, sel, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selector.test(sel.trim())) continue
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) found.set(name, clean(value))
  }
  return found
}

const ours = {
  light: new Map([...tokens(globals, /^:root$/), ...tokens(champion, /^:root:not\(\.hmm-dark\):has/)]),
  dark: new Map([...tokens(globals, /^:root$/), ...tokens(globals, /^:root\.hmm-dark$/), ...tokens(champion, /^:root\.hmm-dark:has/)]),
}
const theirs = {
  light: tokens(prototype, /(^|>)\s*:root$/),
  dark: new Map([...tokens(prototype, /(^|>)\s*:root$/), ...tokens(prototype, /(^|>)\s*:root\.hmm-dark$/)]),
}

// Prototype name → ours, where they differ.
const NAMES: Record<string, string> = {
  page: 'page', surface: 'surface', subtle: 'subtle', border: 'line', 'border-strong': 'line-strong',
  text: 'ink', 'text-2': 'ink-2', muted: 'muted', placeholder: 'placeholder', navy: 'navy', 'navy-soft': 'navy-soft',
  link: 'link', amber: 'amber', 'amber-hover': 'amber-hover', 'on-amber': 'on-amber', 'amber-ink': 'amber-ink', 'amber-tint': 'amber-tint',
  ok: 'ok', 'ok-soft': 'ok-soft', warn: 'warn', 'warn-soft': 'warn-soft', err: 'err', 'err-soft': 'err-soft',
  none: 'none', 'none-soft': 'none-soft', glass: 'glass', 'glass-line': 'glass-line', focus: 'focus', scrim: 'scrim',
}

describe.each(['light', 'dark'] as const)('Champion colours, %s', theme => {
  it.each(Object.entries(NAMES))('--%s matches the prototype', (proto, name) => {
    expect(theirs[theme].get(`--${proto}`), `prototype has no --${proto}`).toBeTruthy()
    expect(ours[theme].get(`--hmm-${name}`)).toBe(theirs[theme].get(`--${proto}`))
  })
})

it('every colour override is limited to pages with the Champion frame', () => {
  const blocks = [...champion.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*--hmm-[\w-]+\s*:[^{}]*)\}/g)]
  expect(blocks.length).toBe(2)
  for (const [, selector] of blocks) expect(selector).toContain(':has([data-portal="champion"])')
  expect(readFileSync('components/champion/champion-shell.tsx', 'utf8')).toContain('data-portal="champion"')
})
