import { describe, expect, it } from 'vitest'
import { createFakeDb, fakeClient } from '@/lib/testing/fake-supabase'
import { loadAccess } from './load-access'
import { appliesToRole, onRoleDefaults } from '../permissions-view'

// HMM-557: "Check a person's access" counts the same permissions as the Role
// defaults screen, and leaves out switches that have no effect for the role.
const GK = '00000000-0000-4000-8000-000000000003'
const CATALOG = [
  { key: 'manage_gatekeepers_add', label: 'Add Gatekeepers', category: 'Community & Gatekeeper Management', display_order: 1, restricted_to: null },
  { key: 'publish_club_announcements', label: 'Publish Club Announcements', category: 'Club Communications & Broadcasts', display_order: 7, restricted_to: null },
  { key: 'view_resources', label: 'View Resources', category: 'Learning Resources & Library', display_order: 9, restricted_to: null },
  { key: 'view_club_announcements', label: 'View Club Announcements', category: 'Club Communications & Broadcasts', display_order: 11, restricted_to: null },
  { key: 'view_event_calendar', label: 'View Event Calendar', category: 'Event Management', display_order: 12, restricted_to: null },
  { key: 'certifications.award', label: 'Award certifications', category: 'Certifications', display_order: 30, restricted_to: null },
]
// The database has no setting for certifications.award, as for several real
// permissions: Role defaults still lists it (off), so the check must too.
const ROWS = CATALOG.filter(c => c.key !== 'certifications.award')
  .map(c => ({ permission: c.key, is_enabled: c.key !== 'manage_gatekeepers_add', source: 'role', source_detail: null }))

const supabase = (role: string) => fakeClient(createFakeDb({
  profiles: [{ id: GK, full_name: 'ZZ Person', role, is_active: true, club: { name: 'ZZ Club' } }],
  permission_catalog: CATALOG,
}, { list_effective_permissions: () => ({ data: ROWS, error: null }) }), 'user') as never

describe('Check a person’s access totals (HMM-557)', () => {
  it('a Gatekeeper: same permissions as Role defaults, without Publish Club Announcements', async () => {
    const r = await loadAccess(supabase('gatekeeper'), GK)
    if (r.kind !== 'person') throw new Error(r.kind)
    const keys = r.modules.flatMap(m => m.items.map(i => i.key))
    expect(keys.sort()).toEqual(['certifications.award', 'manage_gatekeepers_add', 'view_resources'])
    expect({ allowed: r.allowed, total: r.total }).toEqual({ allowed: 1, total: 3 })
    // The same count the Role defaults screen makes from the catalog.
    const shown = CATALOG.filter(c => onRoleDefaults(c) && appliesToRole(c.key, 'gatekeeper'))
    expect(shown.length).toBe(r.total)
  })

  it('a Champion keeps Publish Club Announcements', async () => {
    const r = await loadAccess(supabase('champion'), GK)
    if (r.kind !== 'person') throw new Error(r.kind)
    expect(r.modules.flatMap(m => m.items.map(i => i.key))).toContain('publish_club_announcements')
    expect(r.total).toBe(4)
  })
})
