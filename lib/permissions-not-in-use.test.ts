import { describe, expect, it } from 'vitest'
import { inUse, NOT_IN_USE } from './permissions-catalog'
import { appliesToRole } from '@/app/(dashboard)/super-admin/permissions/permissions-view'

// W5: switches nothing checks are hidden from the Permissions screens.
describe('switches not in use', () => {
  it('lists the five switches that do nothing', () => {
    expect([...NOT_IN_USE].sort()).toEqual(['download_facilitator_kits', 'mark_attendance_badges', 'register_for_training', 'view_club_announcements', 'view_event_calendar'])
  })
  it('hides them for both roles, and keeps switches that work', () => {
    for (const key of NOT_IN_USE) {
      expect(inUse(key)).toBe(false)
      expect(appliesToRole(key, 'champion')).toBe(false)
      expect(appliesToRole(key, 'gatekeeper')).toBe(false)
    }
    expect(appliesToRole('manage_gatekeepers_add', 'champion')).toBe(true)
    expect(appliesToRole('publish_club_announcements', 'champion')).toBe(true)
    expect(appliesToRole('publish_club_announcements', 'gatekeeper')).toBe(false)
  })
})
