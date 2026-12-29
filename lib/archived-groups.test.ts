import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// HMM-553: archived permission groups must stop applying. The functions that
// resolve permissions are SQL, so this checks the migration itself: every
// read of a group's settings or members also requires the group to be active.
const SQL = readFileSync('supabase/migrations/20261228000001_archived_groups_stop_applying.sql', 'utf8')

function fn(name: string) {
  const start = SQL.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`)
  expect(start, name).toBeGreaterThanOrEqual(0)
  return SQL.slice(start, SQL.indexOf('$$;', start))
}

describe('archived groups stop applying (HMM-553)', () => {
  for (const name of ['cert_effective_unchecked', 'effective_permission', 'list_effective_permissions']) {
    it(`${name}: every group lookup joins permission_groups and requires is_active`, () => {
      const body = fn(name)
      const lookups = body.split('FROM public.group_permissions gp').slice(1)
      expect(lookups.length, name).toBeGreaterThan(0)
      for (const l of lookups) {
        const clause = l.slice(0, 260) // the JOINs and WHERE of this one lookup
        expect(clause, name).toMatch(/JOIN public\.permission_groups pg ON pg\.id = gp\.group_id/)
        expect(clause, name).toMatch(/pg\.is_active/)
      }
    })
  }

  it('individual exceptions still come first, deny still wins between groups', () => {
    const body = fn('cert_effective_unchecked')
    expect(body.indexOf('role_overrides')).toBeLessThan(body.indexOf('NOT gp.is_enabled'))
    expect(body.indexOf('NOT gp.is_enabled')).toBeLessThan(body.indexOf('AND gp.is_enabled)'))
  })
})
