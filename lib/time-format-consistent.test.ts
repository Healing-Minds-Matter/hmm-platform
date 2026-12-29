import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// HMM-558: times read "4:02 pm" everywhere, never "04:02 pm". A two-digit hour
// option crept into the event panels and "Updated" lines; this keeps it out.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : []
  })
}

describe('time format (HMM-558)', () => {
  it("no screen uses hour: '2-digit'", () => {
    const offenders = ['app', 'components', 'lib'].flatMap(sourceFiles)
      .filter(f => /hour:\s*'2-digit'/.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })
})
