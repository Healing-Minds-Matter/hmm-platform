// overflow-x-auto also lets a box scroll up and down, and the tabs' -mb-px
// makes them 1px taller than their row, so a tab row that scrolls sideways
// shows a small vertical scrollbar unless it has overflow-y-hidden (HMM-487).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const TAB_ROWS: [name: string, path: string, row: RegExp][] = [
  ['Certifications', 'app/(dashboard)/super-admin/certifications/cert-list-parts.tsx', /<nav aria-label="Certifications" className="([^"]*)"/],
  ['Permissions', 'app/(dashboard)/super-admin/permissions/permission-tabs.tsx', /<nav aria-label="Permissions sections" className="([^"]*)"/],
  ['shared TabBar', 'components/hmm/tab-bar.tsx', /<div role="tablist" aria-label=\{label\} className="([^"]*)"/],
]

describe('tab rows', () => {
  it.each(TAB_ROWS)('%s scrolls sideways but not up and down', (_name, path, row) => {
    const classes = readFileSync(path, 'utf8').match(row)?.[1].split(/\s+/) ?? []
    expect(classes).toContain('overflow-x-auto')
    expect(classes).toContain('overflow-y-hidden')
  })
})
