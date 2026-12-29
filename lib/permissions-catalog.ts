// Permission catalog helpers shared by the Super Admin Permissions screens
// (role defaults, groups, exceptions, effective access). Pure functions, so
// the rules can be unit-tested without a database.
//
// Story 10.15 Scenario 02: a key marked Super Admins only (restricted_to =
// 'super_admin') can never be given to a Champion or Gatekeeper. The screens
// lock it; the database refuses it too (trigger refuse_super_admin_only_permission
// on permissions, role_overrides and group_permissions, and cert_can() for
// delegation — migration 20261103000000_certifications.sql).

import { permissionCategoryTitle } from '@/lib/access-list'

export type CatalogRow = {
  key: string
  label: string
  category: string
  display_order: number
  restricted_to: string | null
}

/**
 * W5 (Tech Lead review, 28 Dec 2026): switches nothing checks yet: no web,
 * app or database rule reads them. They're hidden from every Permissions
 * screen until the feature behind each one exists, so nobody turns one off
 * and expects it to block something. Their stored settings are kept.
 */
export const NOT_IN_USE: readonly string[] = [
  'mark_attendance_badges',
  'register_for_training',
  'download_facilitator_kits',
  'view_club_announcements',
  'view_event_calendar',
]
export const inUse = (key: string) => !NOT_IN_USE.includes(key)

/** Stored category text for the certification keys (permission_catalog.category). */
export const CERTIFICATIONS_CATEGORY = 'Certifications'

/** Short reason shown next to a locked Super-Admin-only permission. */
export const SUPER_ADMIN_ONLY_REASON = 'Super Admins only. This can’t be given to Champions or Gatekeepers.'

export function isSuperAdminOnly(entry: Pick<CatalogRow, 'restricted_to'> | null | undefined): boolean {
  return entry?.restricted_to === 'super_admin'
}

/**
 * Can this setting be saved for a Champion or Gatekeeper (role default,
 * exception or group)? Turning a Super-Admin-only key on is refused; turning
 * it off (or denying it) is always allowed. Unknown keys are refused.
 */
export function permissionSettingRefusal(
  entry: Pick<CatalogRow, 'label' | 'restricted_to'> | null | undefined,
  isEnabled: boolean,
): string | null {
  if (!entry) return 'Unknown permission.'
  if (isEnabled && isSuperAdminOnly(entry)) return `“${entry.label}” is for Super Admins only and can’t be given to anyone else.`
  return null
}

export type PermissionGroupItem = { key: string; label: string; superAdminOnly: boolean }
export type PermissionGroupDisplay = { category: string; title: string; items: PermissionGroupItem[] }

/**
 * Groups permission keys under their catalog category, in catalog order,
 * with plain-English labels. Keys missing from the catalog are kept (under
 * "Other", shown by key) so nothing silently disappears from a screen.
 */
export function groupPermissionKeys(keys: string[], catalog: CatalogRow[]): PermissionGroupDisplay[] {
  const byKey = new Map(catalog.map(c => [c.key, c]))
  const unique = [...new Set(keys)]
  const known = unique
    .map(k => byKey.get(k))
    .filter((c): c is CatalogRow => !!c)
    .sort((a, b) => a.category.localeCompare(b.category) || a.display_order - b.display_order || a.label.localeCompare(b.label))
  const groups = new Map<string, PermissionGroupDisplay>()
  for (const c of known) {
    let g = groups.get(c.category)
    if (!g) { g = { category: c.category, title: permissionCategoryTitle(c.category), items: [] }; groups.set(c.category, g) }
    g.items.push({ key: c.key, label: c.label, superAdminOnly: isSuperAdminOnly(c) })
  }
  const unknown = unique.filter(k => !byKey.has(k)).sort()
  if (unknown.length) {
    groups.set('', { category: '', title: 'Other', items: unknown.map(k => ({ key: k, label: k, superAdminOnly: false })) })
  }
  return [...groups.values()]
}

/** Plain-English label for a key, falling back to the key itself. */
export function permissionLabel(key: string, catalog: Pick<CatalogRow, 'key' | 'label'>[]): string {
  return catalog.find(c => c.key === key)?.label ?? key
}

/**
 * Rows keyed by permission, renamed to "Module: Permission" in plain English
 * (e.g. "Certifications: View certification types"), so a table sorted by name
 * groups them by module. Keys missing from the catalog are left as they are.
 */
export function withPlainNames<T extends { permission: string }>(rows: T[], catalog: CatalogRow[]): T[] {
  const byKey = new Map(catalog.map(c => [c.key, c]))
  return rows.map(r => {
    const c = byKey.get(r.permission)
    return c ? { ...r, permission: `${permissionCategoryTitle(c.category)}: ${c.label}` } : r
  })
}
