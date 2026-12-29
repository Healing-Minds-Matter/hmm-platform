// Pure helpers for the redesigned Permissions page (portal redesign, Dec 2026,
// HMM-346): tab counts, the badges on each role-default row, search on every
// tab, delegation status, audit wording and the confirm messages. No database
// or React here, so the rules can be unit-tested (permissions-view.test.ts).
// The permission rules themselves live in the database and actions/permissions.ts;
// nothing here decides who can do what.

import { permissionCategoryTitle } from '@/lib/access-list'
import { describeDelegationEntry } from '@/lib/delegations-audit'
import { CERTIFICATIONS_CATEGORY, inUse } from '@/lib/permissions-catalog'

// HMM-557: switches that have no effect for a role, so they aren't shown or
// counted for it. Gatekeepers can't post announcements whatever the switch
// says (the "announcements: champion insert" rule only lets Champions and
// Super Admins), so their "Publish Club Announcements" is left out.
export const NOT_FOR_ROLE: Record<string, readonly string[]> = {
  gatekeeper: ['publish_club_announcements'],
}
export const appliesToRole = (key: string, role: string) => inUse(key) && !NOT_FOR_ROLE[role]?.includes(key)

// HMM-557: the permissions on the Role defaults screen (the first ten, plus
// Certifications). "Check a person's access" counts the same ones, so the two
// totals agree.
export const onRoleDefaults = (c: { display_order: number; category: string }) =>
  c.display_order <= 10 || c.category === CERTIFICATIONS_CATEGORY

export const PERMISSIONS_PATH = '/super-admin/permissions'

// Tailwind v4: `focus:outline-none` turns the outline style off, so a focus
// ring also needs `focus-visible:outline-solid` (W5 QA, 8 Dec). The shared
// button classes in components/hmm/ui.tsx don't add it yet; this page does.
export const FOCUS_RING = 'focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'

export type Role = 'champion' | 'gatekeeper'

export const roleName = (role: string | null | undefined): string =>
  role === 'champion' ? 'Champion' : role === 'gatekeeper' ? 'Gatekeeper' : role === 'super_admin' ? 'Super Admin' : role ?? '—'

export const roleNamePlural = (role: Role): string => (role === 'champion' ? 'Champions' : 'Gatekeepers')

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

export const initials = (name: string | null | undefined): string =>
  (name ?? '').trim().split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?'

/** First item of a Supabase embed that may come back as an object or a one-item array. */
export function one<T>(v: T | T[] | null | undefined): T | null {
  if (Array.isArray(v)) return v[0] ?? null
  return v ?? null
}

// ── Search ──────────────────────────────────────────────────────────────────

/** True when there's no search, or any field contains it (case ignored). */
export function matches(q: string | null | undefined, ...fields: (string | null | undefined)[]): boolean {
  const needle = (q ?? '').trim().toLowerCase()
  if (!needle) return true
  return fields.some(f => (f ?? '').toLowerCase().includes(needle))
}

/** ?q= from the URL: first value, trimmed, at most 100 characters. */
export function parseQuery(raw: string | string[] | undefined): string {
  const v = Array.isArray(raw) ? raw[0] : raw
  return (v ?? '').trim().slice(0, 100)
}

/** A tab's address with its search (and page, when past the first). */
export function tabHref(path: string, params: { q?: string; page?: number; role?: string } = {}): string {
  const sp = new URLSearchParams()
  if (params.role) sp.set('role', params.role)
  if (params.q) sp.set('q', params.q)
  if (params.page && params.page > 1) sp.set('page', String(params.page))
  const s = sp.toString()
  return s ? `${path}?${s}` : path
}

export type ExceptionRow = {
  id: string
  user_id: string
  permission: string
  is_enabled: boolean
  name: string | null
  role: string | null
  club: string | null
  label: string
}

export function filterExceptions(rows: ExceptionRow[], q: string): ExceptionRow[] {
  return rows.filter(r => matches(q, r.name, r.label, r.permission, r.club, roleName(r.role)))
}

export type GroupRow = {
  id: string
  name: string
  description: string | null
  is_active: boolean
  members: { name: string; role: string | null }[]
  /** Plain-English labels of the permissions the group sets. */
  permissionLabels: string[]
}

export function filterGroups(rows: GroupRow[], q: string): GroupRow[] {
  return rows.filter(g => matches(q, g.name, g.description, ...g.members.map(m => m.name), ...g.permissionLabels))
}

// ── Delegations ─────────────────────────────────────────────────────────────

export type DelegationInput = {
  starts_at: string
  ends_at: string
  ended_early_at: string | null
  ended_reason?: string | null
  /** Is the delegator's account still active? Unknown counts as active, as before. */
  delegatorActive: boolean
}

export type DelegationStatusKey = 'active' | 'scheduled' | 'expired' | 'ended_early' | 'ended_deactivated'
export type Tone = 'ok' | 'info' | 'none'

export const DELEGATION_STATUS: Record<DelegationStatusKey, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'ok' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  expired: { label: 'Expired', tone: 'none' },
  ended_early: { label: 'Ended early', tone: 'none' },
  ended_deactivated: { label: 'Ended (delegator deactivated)', tone: 'none' },
}

/** Same rules as the page before the redesign. */
export function delegationStatus(d: DelegationInput, now: Date = new Date()): DelegationStatusKey {
  if (d.ended_early_at) return d.ended_reason === 'delegator_deactivated' ? 'ended_deactivated' : 'ended_early'
  if (!d.delegatorActive) return 'ended_deactivated'
  if (new Date(d.starts_at) > now) return 'scheduled'
  if (new Date(d.ends_at) <= now) return 'expired'
  return 'active'
}

/** "End early" shows only for a delegation that hasn't ended (active or scheduled). */
export function canEndDelegation(d: DelegationInput, now: Date = new Date()): boolean {
  return !d.ended_early_at && d.delegatorActive && new Date(d.ends_at) > now
}

export type DelegationRow = DelegationInput & {
  id: string
  delegator: { name: string | null; club: string | null }
  delegate: { name: string | null; club: string | null }
}

export function filterDelegations(rows: DelegationRow[], q: string): DelegationRow[] {
  return rows.filter(d => matches(q, d.delegator.name, d.delegate.name, d.delegator.club, d.delegate.club))
}

// ── Tab counts ──────────────────────────────────────────────────────────────

export type TabKey = 'defaults' | 'exceptions' | 'groups' | 'delegations' | 'audit'

export type TabCounts = { exceptions: number; groups: number; delegations: number }

/** Exceptions: all; Groups: active ones; Delegations: active right now (as in the design). */
export function tabCounts(input: { exceptionCount: number; groups: { is_active: boolean }[]; delegations: DelegationInput[] }, now: Date = new Date()): TabCounts {
  return {
    exceptions: input.exceptionCount,
    groups: input.groups.filter(g => g.is_active).length,
    delegations: input.delegations.filter(d => delegationStatus(d, now) === 'active').length,
  }
}

export const TABS: { key: TabKey; label: string; href: string }[] = [
  { key: 'defaults', label: 'Role defaults', href: PERMISSIONS_PATH },
  { key: 'exceptions', label: 'Individual exceptions', href: `${PERMISSIONS_PATH}/exceptions` },
  { key: 'groups', label: 'Groups', href: `${PERMISSIONS_PATH}/groups` },
  { key: 'delegations', label: 'Delegations', href: `${PERMISSIONS_PATH}/delegations` },
  { key: 'audit', label: 'Audit history', href: `${PERMISSIONS_PATH}/audit` },
]

/** Which tab a path belongs to. The access check and a person's full breakdown sit under Role defaults. */
export function activeTab(pathname: string): TabKey {
  const rest = pathname.startsWith(PERMISSIONS_PATH) ? pathname.slice(PERMISSIONS_PATH.length) : ''
  const first = rest.split('/').filter(Boolean)[0]
  switch (first) {
    case 'exceptions': return 'exceptions'
    case 'groups': return 'groups'
    case 'delegations': return 'delegations'
    case 'audit': return 'audit'
    default: return 'defaults'
  }
}

// ── Role-default badges ─────────────────────────────────────────────────────

export type OverrideForBadge = { permission: string; is_enabled: boolean; role: string | null }
export type GroupForBadge = { is_active: boolean; permissions: string[]; memberRoles: (string | null)[] }

export type Badges = {
  superAdminOnly: boolean
  /** Exceptions for people with this role, on this permission. */
  exceptions: number
  /** Of those, how many deny it. */
  denied: number
  /** Active groups that set this permission and have a member with this role. */
  groups: number
}

export function permissionBadges(key: string, role: Role, restrictedTo: string | null, overrides: OverrideForBadge[], groups: GroupForBadge[]): Badges {
  const mine = overrides.filter(o => o.permission === key && o.role === role)
  return {
    superAdminOnly: restrictedTo === 'super_admin',
    exceptions: mine.length,
    denied: mine.filter(o => !o.is_enabled).length,
    groups: groups.filter(g => g.is_active && g.permissions.includes(key) && g.memberRoles.includes(role)).length,
  }
}

// ── Confirm messages and the actions behind them ────────────────────────────

export function revokeMessage(name: string | null, label: string, role: string | null): string {
  // Not "goes back to the role default": a group setting may apply instead.
  return `${name ?? 'This person'} goes back to their group setting or the ${roleName(role)} default for “${label}”.`
}

export function endEarlyMessage(delegator: string | null, delegate: string | null): string {
  return `${delegate ?? 'The delegate'} stops borrowing ${delegator ?? 'the delegator'}’s access straight away. This can’t be undone; create a new delegation if it’s needed again.`
}

export const ARCHIVE_GROUP_MESSAGE = 'Members lose any permission that came only from this group, and go back to their role default (or another group they still belong to). Archived groups can’t be brought back.'

export function removeMemberMessage(name: string | null, group: string): string {
  return `${name ?? 'This person'} loses any permission that came only from “${group}”.`
}

export function formData(fields: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

/** The short messages shown once a change is saved (HMM-496). */
export const SAVED = {
  exceptionGranted: 'Exception granted',
  exceptionRevoked: 'Exception revoked',
  delegationCreated: 'Delegation created',
  delegationEnded: 'Delegation ended early',
  groupCreated: 'Group created',
  groupArchived: 'Group archived',
  memberAdded: 'Member added',
  memberRemoved: 'Member removed',
  groupPermissionChanged: 'Group permission changed',
} as const

export function roleDefaultSaved(role: Role, on: boolean): string {
  return `${on ? 'Allowed' : 'Turned off'} for all ${roleNamePlural(role)} by default`
}

/**
 * Runs a server action with these fields. Returns { error } when it wasn't
 * saved (a thrown error, e.g. no connection, gives a plain message), and calls
 * onSaved only when the action answered { success: true }. A redirect is
 * passed on, for Next to follow.
 */
export async function saveWith(action: (fd: FormData) => Promise<unknown>, fields: Record<string, string>, onSaved?: () => void): Promise<{ error: string } | undefined> {
  let result: unknown
  try {
    result = await action(formData(fields))
  } catch (e) {
    if (isNextRedirect(e)) throw e
    return { error: 'Couldn’t reach the server. Check your connection and try again.' }
  }
  if (result && typeof result === 'object') {
    if ('error' in result && typeof result.error === 'string') return { error: result.error }
    if ('success' in result && result.success === true) onSaved?.()
  }
  return undefined
}

/**
 * The onConfirm for a ConfirmDialog: saveWith, where { error } keeps the
 * dialog open with the message. For an action that redirects once saved, pass
 * where it goes as savedPath: any other redirect (e.g. to sign in) isn't a save.
 */
export function confirmWith(action: (fd: FormData) => Promise<unknown>, fields: Record<string, string>, onSaved?: () => void, savedPath?: string) {
  return async (): Promise<{ error: string } | undefined> => {
    try {
      return await saveWith(action, fields, onSaved)
    } catch (e) {
      // The action redirected (e.g. Archive goes back to the Groups tab): Next
      // is already navigating, so keep the dialog in its saving state until
      // the page changes rather than showing an error.
      if (savedPath && redirectPath(e) === savedPath) onSaved?.()
      return new Promise<undefined>(() => {})
    }
  }
}

/** A redirect thrown by a server action (Next marks it with a NEXT_REDIRECT digest). */
export function isNextRedirect(e: unknown): boolean {
  return !!e && typeof e === 'object' && typeof (e as { digest?: unknown }).digest === 'string' && (e as { digest: string }).digest.startsWith('NEXT_REDIRECT')
}

/** Where a server action's redirect goes ("NEXT_REDIRECT;push;/path;307;"), or null if it isn't one. */
export function redirectPath(e: unknown): string | null {
  return isNextRedirect(e) ? (e as { digest: string }).digest.split(';').slice(2, -2).join(';') : null
}

// ── Audit history ───────────────────────────────────────────────────────────

export const AUDIT_ACTION_LABEL: Record<string, string> = {
  'permission.role_default_updated': 'Role default changed',
  'permission.individual_exception_granted': 'Individual exception granted',
  'permission.individual_exception_revoked': 'Individual exception revoked',
  'permission_group.created': 'Group created',
  'permission_group.archived': 'Group archived',
  'permission_group.member_added': 'Group member added',
  'permission_group.member_removed': 'Group member removed',
  'permission_group.permission_updated': 'Group permission changed',
  'role_delegation.created': 'Delegation created',
  'role_delegation.ended_manually': 'Delegation ended manually',
  'role_delegation.ended_delegator_deactivated': 'Delegation ended (delegator deactivated)',
  'role_delegation.ended_club_or_role_changed': 'Delegation ended (club changed)',
  'role_delegation.activated': 'Delegation started',
  'role_delegation.expired': 'Delegation expired',
}

/** Scheduled entries (no person behind them) read as the system. */
export function auditActor(action: string, actorName: string | null | undefined): string {
  if (actorName) return actorName
  return action === 'role_delegation.activated' || action === 'role_delegation.expired' ? 'System (scheduled)' : '—'
}

type Details = Record<string, unknown>
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

/** Every person id named in an entry's details, for one name lookup. */
export function auditPeopleIds(entries: { action: string; details: Details | null }[]): string[] {
  const ids = new Set<string>()
  for (const e of entries) {
    const d = e.details
    if (!d) continue
    for (const k of ['user_id', 'delegator_id', 'delegate_id']) if (str(d[k])) ids.add(d[k] as string)
    if (Array.isArray(d.delegate_ids)) for (const id of d.delegate_ids) if (str(id)) ids.add(id as string)
  }
  return [...ids]
}

/** The group ids behind group entries (audit_logs.entity_id), for one name lookup. */
export function auditGroupIds(entries: { action: string; entity_id?: string | null }[]): string[] {
  const ids = new Set<string>()
  for (const e of entries) if (e.action.startsWith('permission_group.') && str(e.entity_id)) ids.add(e.entity_id as string)
  return [...ids]
}

/**
 * The Details column in plain English: people by name and permissions by
 * their label. A person who can't be found is "a removed user" (never an id);
 * a permission not in the catalog keeps its key.
 *
 * HMM-561: group entries start with the group's name (Story 9.3 Sc05), from
 * `groupName` (looked up by entity_id); undefined means "not looked up", null
 * means the group can't be found.
 */
export function describeAudit(action: string, details: Details | null, names: Map<string, string>, labels: Map<string, string>, groupName?: string | null): string {
  const d = details ?? {}
  if (action.startsWith('role_delegation.')) return describeDelegationEntry(action, d, names)
  const body = describeAuditBody(action, d, names, labels)
  if (!action.startsWith('permission_group.') || groupName === undefined || action === 'permission_group.created') return body || (action === 'permission_group.archived' ? 'Group archived' : '')
  const group = groupName ? `“${groupName}”` : 'a removed group'
  return body ? `${group} · ${body}` : group
}

function describeAuditBody(action: string, d: Details, names: Map<string, string>, labels: Map<string, string>): string {
  const who = (id: unknown) => (str(id) ? names.get(id as string) ?? 'a removed user' : 'a removed user')
  const perm = (k: unknown) => (str(k) ? labels.get(k as string) ?? (k as string) : '—')
  const onOff = (v: unknown) => (v ? 'Enabled' : 'Disabled')
  switch (action) {
    case 'permission.role_default_updated':
      return `${roleName(str(d.role))} · ${perm(d.permission)} → ${onOff(d.new_value)} (was ${d.prior_value === null || d.prior_value === undefined ? 'not set' : onOff(d.prior_value)})`
    case 'permission.individual_exception_granted':
      return `${who(d.user_id)} · ${perm(d.permission)} → ${d.is_enabled ? 'Allow' : 'Deny'}`
    case 'permission.individual_exception_revoked':
      return `${who(d.user_id)} · ${perm(d.permission)} exception removed`
    case 'permission_group.created':
      return str(d.name) ? `“${d.name}”` : ''
    case 'permission_group.archived':
      return ''
    case 'permission_group.member_added':
    case 'permission_group.member_removed':
      return who(d.user_id)
    case 'permission_group.permission_updated': {
      const setting = str(d.new_setting)
      const shown = setting === 'allow' ? 'Allow' : setting === 'deny' ? 'Deny' : setting === 'unset' ? 'Not set' : setting ?? '—'
      return `${perm(d.permission)} → ${shown}`
    }
    default:
      return ''
  }
}

export type AuditEntry = { id: string; action: string; when: string; actor: string; actionLabel: string; details: string }

export function filterAudit(rows: AuditEntry[], q: string): AuditEntry[] {
  return rows.filter(r => matches(q, r.actor, r.actionLabel, r.details, r.when))
}

/** How many of the newest entries a search looks through. */
export const AUDIT_SEARCH_LIMIT = 1000

// ── Grouping a person's access by module ────────────────────────────────────

export type CatalogEntry = { key: string; label: string; category: string; display_order: number; restricted_to: string | null }
export type EffectiveInput = { permission: string; is_enabled: boolean; source: string; source_detail: Record<string, unknown> | null }
export type AccessItem = {
  key: string
  label: string
  allowed: boolean
  source: 'individual' | 'group' | 'role' | 'delegated' | 'other'
  /** e.g. "Exception", "Group · District coordinators", "Default · Champion". */
  why: string
  superAdminOnly: boolean
}
export type AccessModule = { title: string; items: AccessItem[] }

function sourceWhy(row: EffectiveInput, role: string): { source: AccessItem['source']; why: string } {
  const detail = row.source_detail ?? {}
  switch (row.source) {
    case 'individual': return { source: 'individual', why: 'Individual exception' }
    case 'group': {
      const list = (detail[row.is_enabled ? 'allowing_groups' : 'denying_groups'] as { name?: string }[] | undefined) ?? []
      const names = list.map(g => g.name).filter(Boolean).join(', ')
      return { source: 'group', why: names ? `Group · ${names}` : 'Group setting' }
    }
    case 'role':
      return { source: 'role', why: detail.note ? `No ${roleName(role)} default set, so denied` : `Default · ${roleName(role)}` }
    case 'delegated': return { source: 'delegated', why: 'Borrowed through a delegation' }
    default: return { source: 'other', why: '' }
  }
}

/** A person's effective permissions grouped by module, in catalog order. Keys not in the catalog go under "Other". */
export function groupAccess(rows: EffectiveInput[], catalog: CatalogEntry[], role: string): AccessModule[] {
  const byKey = new Map(catalog.map(c => [c.key, c]))
  const modules = new Map<string, { order: string; items: (AccessItem & { order: number })[] }>()
  for (const r of rows) {
    const c = byKey.get(r.permission)
    const title = c ? permissionCategoryTitle(c.category) : 'Other'
    const sortKey = c ? c.category : '￿'
    let m = modules.get(title)
    if (!m) { m = { order: sortKey, items: [] }; modules.set(title, m) }
    const { source, why } = sourceWhy(r, role)
    m.items.push({ key: r.permission, label: c?.label ?? r.permission, allowed: r.is_enabled, source, why, superAdminOnly: c?.restricted_to === 'super_admin', order: c?.display_order ?? 9999 })
  }
  return [...modules.entries()]
    .sort((a, b) => a[1].order.localeCompare(b[1].order))
    .map(([title, m]) => ({ title, items: m.items.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label)).map(({ key, label, allowed, source, why, superAdminOnly }) => ({ key, label, allowed, source, why, superAdminOnly })) }))
}
