import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// HMM-574: after reactivating, the action's revalidatePath re-renders the
// Reactivate page with the person now active. If the page stops rendering the
// form at that point, the form's success effect never runs and the sheet
// never closes. The pages must keep rendering the form, telling it whether
// the person is active.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const base = 'app/(dashboard)/super-admin'

describe.each([
  ['champions', 'champion', 'reactivate-champion-form.tsx'],
  ['gatekeepers', 'gatekeeper', 'reactivate-gatekeeper-sheet.tsx'],
])('%s reactivate', (who, one, form) => {
  it.each([
    `${base}/${who}/@modal/(.)[id]/reactivate/page.tsx`,
    `${base}/${who}/[id]/reactivate/page.tsx`,
  ])('%s keeps rendering the form for an active person', p => {
    const s = read(p)
    expect(s).not.toMatch(new RegExp(`if \\(${one}\\.is_active\\)`))
    expect(s).toContain(`alreadyActive={${one}.is_active}`)
  })

  it('the form closes on success even when the person is now active', () => {
    const s = read(`${base}/${who}/[id]/reactivate/${form}`)
    expect(s).toContain('if (state?.success) close()')
    expect(s).toContain('if (alreadyActive && !state?.success)')
    // The note comes after the success effect, so the effect always exists.
    expect(s.indexOf('if (state?.success) close()')).toBeLessThan(s.indexOf('if (alreadyActive && !state?.success)'))
  })
})
