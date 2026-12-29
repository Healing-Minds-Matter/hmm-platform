import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// HMM-574: after reactivating, the Reactivate sheet/page re-renders for an
// active person. It must move on to their details page, never render nothing
// (the sheet's form then can't close) or a dead-end "already active" page.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const base = 'app/(dashboard)/super-admin'

describe.each([
  ['champions', 'champion'],
  ['gatekeepers', 'gatekeeper'],
])('%s reactivate', (who, one) => {
  it('sheet goes to the details page once the person is active', () => {
    const s = read(`${base}/${who}/@modal/(.)[id]/reactivate/page.tsx`)
    expect(s).toContain(`if (${one}.is_active) return <GoToDetails href={\`/super-admin/${who}/\${${one}.id}\`} />`)
    expect(s).not.toMatch(/is_active\) return null/)
  })

  it('full page goes to the details page once the person is active', () => {
    const s = read(`${base}/${who}/[id]/reactivate/page.tsx`)
    expect(s).toContain(`<GoToDetails href={\`/super-admin/${who}/\${${one}.id}\`}`)
  })

  it('closing the sheet does not go back a second time', () => {
    const s = read(`${base}/${who}/@modal/(.)[id]/reactivate/reactivate-${one}-modal.tsx`)
    expect(s).toContain("window.location.pathname.endsWith('/reactivate')")
  })
})

it('GoToDetails replaces the address, so Back does not reopen the sheet', () => {
  const s = read('components/hmm/go-to-details.tsx')
  expect(s).toContain('router.replace(href, { scroll: false })')
  expect(s).not.toContain('router.push')
})
