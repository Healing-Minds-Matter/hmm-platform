import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// HMM-560: the access screens list what cert_can() really allows, including a
// permission borrowed through an active delegation. The function is SQL, so
// this checks the migration itself against the rules cert_can() uses.
const SQL = readFileSync('supabase/migrations/20261229000000_access_screen_includes_delegation.sql', 'utf8')
const body = SQL.slice(SQL.indexOf('CREATE OR REPLACE FUNCTION public.list_effective_permissions('), SQL.lastIndexOf('$$;'))

describe('access screen includes delegated access (HMM-560)', () => {
  it('keeps the same access check: yourself, or a Super Admin', () => {
    expect(body).toMatch(/p_user_id IS DISTINCT FROM auth\.uid\(\) AND public\.current_user_role\(\) IS DISTINCT FROM 'super_admin'/)
  })

  it('borrows only through active delegations to this person, resolved like cert_can()', () => {
    const lookup = body.slice(body.indexOf('LEFT JOIN LATERAL'))
    expect(lookup).toMatch(/FROM public\.v_active_role_delegations rd/)
    expect(lookup).toMatch(/rd\.delegate_id = p_user_id/)
    expect(lookup).toMatch(/public\.cert_effective_unchecked\(rd\.delegator_id, o\.permission\)/)
  })

  it('never borrows a Super-Admin-only permission, as cert_can() refuses those', () => {
    expect(body).toMatch(/pc\.restricted_to = 'super_admin'/)
  })

  it('only adds access: an allowed permission keeps its own source', () => {
    expect(body).toMatch(/\(o\.is_enabled OR d\.delegator_id IS NOT NULL\)/)
    expect(body).toMatch(/WHEN NOT o\.is_enabled AND d\.delegator_id IS NOT NULL THEN 'delegated'::public\.permission_source ELSE o\.source END/)
    expect(body).toMatch(/jsonb_build_object\('borrowed_from', d\.delegator_id\)/)
  })

  it('archived groups still don’t count (HMM-553)', () => {
    const groups = body.slice(body.indexOf('FROM public.group_permissions gp'), body.indexOf('HMM-560: what a delegator'))
    expect(groups).toMatch(/JOIN public\.permission_groups pg ON pg\.id = gp\.group_id/)
    expect(groups).toMatch(/pg\.is_active/)
  })
})
