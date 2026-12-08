import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CERTIFICATIONS_CATEGORY,
  groupPermissionKeys,
  isSuperAdminOnly,
  permissionLabel,
  permissionSettingRefusal,
  withPlainNames,
  type CatalogRow,
} from './permissions-catalog'
import { planExceptionGrant } from './exception-grant'

// Story 10.15: the Certifications card and the Super-Admin-only rule (Scenario 02).
// Made-up catalog rows, shaped like permission_catalog.
const cert = (key: string, label: string, order: number, restricted: string | null = null): CatalogRow =>
  ({ key, label, category: CERTIFICATIONS_CATEGORY, display_order: order, restricted_to: restricted })

const CATALOG: CatalogRow[] = [
  { key: 'view_event_calendar', label: 'View Event Calendar', category: 'Events & QPR Training Sessions', display_order: 4, restricted_to: null },
  cert('certifications.types.view', 'View certification types', 101),
  cert('certifications.types.manage', 'Manage certification types', 102, 'super_admin'),
  cert('certifications.types.retire', 'Retire certification types', 103, 'super_admin'),
  cert('certifications.design.manage', 'Design digital certificates', 104, 'super_admin'),
  cert('certifications.award', 'Add official certificates', 105),
  cert('certifications.self.manage', 'Add own certifications', 110),
]
const byKey = (k: string) => CATALOG.find(c => c.key === k)

const SUPER_ADMIN_ONLY = ['certifications.types.manage', 'certifications.types.retire', 'certifications.design.manage']

describe('permissionSettingRefusal (Story 10.15 Sc02)', () => {
  it.each(SUPER_ADMIN_ONLY)('refuses turning on %s for anyone else', key => {
    expect(permissionSettingRefusal(byKey(key), true)).toMatch(/Super Admins only/)
  })

  it.each(SUPER_ADMIN_ONLY)('allows turning off / denying %s', key => {
    expect(permissionSettingRefusal(byKey(key), false)).toBeNull()
  })

  it('allows ordinary certification keys either way', () => {
    expect(permissionSettingRefusal(byKey('certifications.award'), true)).toBeNull()
    expect(permissionSettingRefusal(byKey('certifications.award'), false)).toBeNull()
  })

  it('refuses unknown keys', () => {
    expect(permissionSettingRefusal(undefined, true)).toBe('Unknown permission.')
    expect(permissionSettingRefusal(null, false)).toBe('Unknown permission.')
  })

  it('isSuperAdminOnly only matches restricted_to = super_admin', () => {
    expect(isSuperAdminOnly(byKey('certifications.design.manage'))).toBe(true)
    expect(isSuperAdminOnly(byKey('certifications.types.view'))).toBe(false)
    expect(isSuperAdminOnly(null)).toBe(false)
  })
})

describe('individual exceptions refuse Super-Admin-only certification keys', () => {
  it('Allow: refused; Deny: saved', () => {
    const allow = planExceptionGrant(['certifications.types.manage', 'certifications.award'], true, CATALOG, [])
    expect(allow.refused.map(r => r.key)).toEqual(['certifications.types.manage'])
    expect(allow.toSave.map(r => r.key)).toEqual(['certifications.award'])

    const deny = planExceptionGrant(['certifications.types.manage'], false, CATALOG, [{ permission: 'certifications.types.manage', is_enabled: true }])
    expect(deny.refused).toEqual([])
    expect(deny.toSave.map(r => r.key)).toEqual(['certifications.types.manage'])
  })
})

describe('groupPermissionKeys', () => {
  it('groups keys under their module, in catalog order, with plain-English labels', () => {
    const groups = groupPermissionKeys(
      ['certifications.self.manage', 'view_event_calendar', 'certifications.types.manage', 'certifications.types.view'],
      CATALOG,
    )
    expect(groups.map(g => g.title)).toEqual(['Certifications', 'Events & Certification Programmes'])
    expect(groups[0].items).toEqual([
      { key: 'certifications.types.view', label: 'View certification types', superAdminOnly: false },
      { key: 'certifications.types.manage', label: 'Manage certification types', superAdminOnly: true },
      { key: 'certifications.self.manage', label: 'Add own certifications', superAdminOnly: false },
    ])
  })

  it('keeps keys missing from the catalog under Other, and lists each key once', () => {
    const groups = groupPermissionKeys(['zz_unknown', 'certifications.award', 'certifications.award'], CATALOG)
    expect(groups.map(g => g.title)).toEqual(['Certifications', 'Other'])
    expect(groups[0].items).toHaveLength(1)
    expect(groups[1].items).toEqual([{ key: 'zz_unknown', label: 'zz_unknown', superAdminOnly: false }])
  })

  it('returns nothing for no keys', () => {
    expect(groupPermissionKeys([], CATALOG)).toEqual([])
  })

  it('withPlainNames renames rows to "Module: Permission" and keeps unknown keys', () => {
    const rows = [
      { permission: 'certifications.types.manage', is_enabled: false },
      { permission: 'zz_unknown', is_enabled: true },
    ]
    expect(withPlainNames(rows, CATALOG)).toEqual([
      { permission: 'Certifications: Manage certification types', is_enabled: false },
      { permission: 'zz_unknown', is_enabled: true },
    ])
  })

  it('permissionLabel falls back to the key', () => {
    expect(permissionLabel('certifications.award', CATALOG)).toBe('Add official certificates')
    expect(permissionLabel('zz_unknown', CATALOG)).toBe('zz_unknown')
  })
})

// The database is the final word (Scenario 02 "including at the database level").
// These read the migration files, so the rule can't be dropped without a test failing.
describe('the database refuses Super-Admin-only keys (migrations)', () => {
  const dir = join(process.cwd(), 'supabase', 'migrations')
  const all = readdirSync(dir).filter(f => f.endsWith('.sql')).sort().map(f => readFileSync(join(dir, f), 'utf8')).join('\n')
  const certSql = readFileSync(join(dir, '20261103000000_certifications.sql'), 'utf8')

  it('marks exactly the three keys as Super Admins only in the catalog seed', () => {
    const restricted = [...certSql.matchAll(/\('(certifications\.[a-z.]+)',[^\n]*'super_admin'\)/g)].map(m => m[1]).sort()
    expect(restricted).toEqual([...SUPER_ADMIN_ONLY].sort())
  })

  it.each(['permissions', 'role_overrides', 'group_permissions'])('has a refusal trigger on %s (role defaults, exceptions, groups)', table => {
    expect(all).toMatch(new RegExp(`BEFORE INSERT OR UPDATE ON public\\.${table}\\s+FOR EACH ROW EXECUTE FUNCTION public\\.refuse_super_admin_only_permission\\(\\)`))
  })

  it('cert_can refuses Super-Admin-only keys for non-Super-Admins before looking at delegation (latest definition)', () => {
    const defs = all.split('CREATE OR REPLACE FUNCTION public.cert_can(').slice(1)
    const latest = defs[defs.length - 1].split('$$;')[0]
    const restrictedCheck = latest.indexOf("IF v_restricted = 'super_admin' THEN RETURN false")
    const delegationCheck = latest.indexOf('v_active_role_delegations')
    expect(restrictedCheck).toBeGreaterThan(-1)
    expect(delegationCheck).toBeGreaterThan(restrictedCheck)
  })
})
