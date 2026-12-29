// HMM-474: the redesigned Champion Permissions panel shows plain names
// ("Certifications: …"), not raw permission codes. Made-up data only.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadChampionPermissions, PERMISSIONS_LOAD_ERROR, type PermissionsReader } from './load-champion-permissions'

const CATALOG = [
  { key: 'certifications.review.verify', label: 'Verify self-reported certifications', category: 'Certifications', display_order: 112, restricted_to: null },
  { key: 'gatekeepers.view', label: 'View gatekeepers', category: 'Gatekeepers', display_order: 1, restricted_to: null },
]
const ROWS = [
  { permission: 'certifications.review.verify', is_enabled: true, source: 'role', source_detail: null },
  { permission: 'zz.unknown.key', is_enabled: false, source: 'individual', source_detail: null },
]

function fakeReader(opts: { rows?: unknown; rowsError?: unknown; catalog?: unknown; catalogError?: unknown }) {
  const calls: string[] = []
  const reader: PermissionsReader = {
    rpc(fn, args) {
      calls.push(`rpc:${fn}:${args.p_user_id}`)
      return Promise.resolve({ data: opts.rows ?? null, error: opts.rowsError ?? null })
    },
    from(table) {
      return {
        select(columns) {
          calls.push(`from:${table}:${columns}`)
          return Promise.resolve({ data: opts.catalog ?? null, error: opts.catalogError ?? null })
        },
      }
    },
  }
  return { reader, calls }
}

describe('loadChampionPermissions', () => {
  it('reads the champion’s effective permissions and the catalog', async () => {
    const { reader, calls } = fakeReader({ rows: ROWS, catalog: CATALOG })
    await loadChampionPermissions(reader, 'zz-champion-1')
    expect(calls).toContain('rpc:list_effective_permissions:zz-champion-1')
    expect(calls).toContain('from:permission_catalog:key, label, category, display_order, restricted_to')
  })

  it('shows "Module: Name" for known keys and keeps unknown keys as they are', async () => {
    const { reader } = fakeReader({ rows: ROWS, catalog: CATALOG })
    const { rows, error } = await loadChampionPermissions(reader, 'zz-champion-1')
    expect(error).toBeUndefined()
    expect(rows.map(r => r.permission)).toEqual(['Certifications: Verify self-reported certifications', 'zz.unknown.key'])
    expect(rows[0]).toMatchObject({ is_enabled: true, source: 'role' })
  })

  it('keeps the codes (nothing disappears) when the catalog can’t be read', async () => {
    const { reader } = fakeReader({ rows: ROWS, catalogError: { message: 'nope' } })
    const { rows, error } = await loadChampionPermissions(reader, 'zz-champion-1')
    expect(error).toBeUndefined()
    expect(rows.map(r => r.permission)).toEqual(['certifications.review.verify', 'zz.unknown.key'])
  })

  it('returns the plain error message when the permissions can’t be loaded', async () => {
    const { reader } = fakeReader({ rowsError: { message: 'boom' }, catalog: CATALOG })
    const { rows, error } = await loadChampionPermissions(reader, 'zz-champion-1')
    expect(rows).toEqual([])
    expect(error).toBe(PERMISSIONS_LOAD_ERROR)
    expect(error).not.toMatch(/boom/)
  })

  it('is used by both the panel page and the side sheet, not the shared table', () => {
    const dir = join(process.cwd(), 'app/(dashboard)/super-admin')
    for (const page of ['champions/[id]/permissions/page.tsx', 'champions/@modal/(.)[id]/permissions/page.tsx']) {
      const src = readFileSync(join(dir, page), 'utf8')
      expect(src).toContain('loadChampionPermissions(supabase, id)')
      expect(src).not.toContain("rpc('list_effective_permissions'")
    }
    const table = readFileSync(join(dir, 'permissions/effective/effective-permissions-table.tsx'), 'utf8')
    expect(table).not.toContain('withPlainNames')
  })
})
