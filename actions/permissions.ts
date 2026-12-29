'use server'

import { revalidatePath } from 'next/cache'
import { loginPath } from '@/lib/login-redirect.server'
import { redirect } from 'next/navigation'
import { requirePermissionManager, type Caller } from '@/lib/auth/guards.server'
import { invalid, type FieldErrors } from '@/lib/form-errors'
import { describeGrantPlan, planExceptionGrant } from '@/lib/exception-grant'
import { orgDayEndIso, orgDayStartIso } from '@/lib/org-date'
import { coverRuleMessage, delegationRuleError, type DelegationParty } from '@/lib/delegation-rule'
import { searchActivePeople } from '@/lib/people-search.server'
import { PEOPLE_SEARCH_LIMIT, type PickerPerson } from '@/lib/permission-form-view'

export type PermissionActionState = { error?: string } | null

/**
 * HMM-497: whether a change was saved. The page must be able to tell, so every
 * failure says why in plain English (never the database's own text) and only
 * a confirmed save (or a setting that was already in place) is a success.
 */
export type PermissionSaveResult = { error: string } | { success: true }

// Review Finding 9: every action here checks the caller first (an active
// Super Admin with a verified session), then makes the change with the
// caller's own client, so the database rules apply too. The server writes no
// audit entries for these changes: the database does, in the same
// transaction, only for rows that really changed, with the real caller as
// the actor (migration 20261113000005).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v)
const PERMISSION_KEY_RE = /^[a-z0-9_.]{1,80}$/
const isPermissionKey = (v: unknown): v is string => typeof v === 'string' && PERMISSION_KEY_RE.test(v)

/** The caller, or the guard's message (after redirecting a signed-out caller to sign in). */
async function permissionManagerOrError(): Promise<Caller | { error: string }> {
  const guard = await requirePermissionManager()
  if (guard.ok) return guard.caller
  if (guard.reason === 'unauthenticated') redirect(await loginPath())
  return { error: guard.message }
}

// ── Story 9.1: Role-Based Default Permissions ──────────────────────────────

// Fix L: returns null when saved (or already set), or { error } so the switch
// can flip back and say why. Same checks as before; only the answer is new.
export async function updateRoleDefaultAction(formData: FormData): Promise<PermissionActionState> {
  const role = formData.get('role') as string
  const permission = formData.get('permission') as string
  const isEnabled = formData.get('is_enabled') === 'true'

  if (role !== 'champion' && role !== 'gatekeeper') return { error: 'This role can’t be changed here.' }
  if (!isPermissionKey(permission)) return { error: 'Unknown permission.' }

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller
  const supabase = caller.supabase

  const { data: existing, error: readError } = await supabase
    .from('permissions')
    .select('id, is_enabled')
    .eq('role', role)
    .eq('permission', permission)
    .maybeSingle()
  if (readError) return { error: SAVE_FAILED }
  if (existing && existing.is_enabled === isEnabled) return null // nothing to change

  const { error } = await supabase
    .from('permissions')
    .upsert(
      { role, permission, is_enabled: isEnabled, updated_by: caller.id },
      { onConflict: 'role,permission' }
    )
  if (error) return { error: SAVE_FAILED }

  revalidatePath('/super-admin/permissions')
  return null
}

const SAVE_FAILED = 'Couldn’t save the change. Please try again.'
const BAD_REQUEST = 'Something was wrong with that request. Refresh the page and try again.'
// The save ran but matched no row: someone else got there first, or it never existed.
const REFRESH = 'Refresh the page to see the latest.'

// ── Story 9.2: Individual Permission Exception ─────────────────────────────

export type ExceptionActionState = {
  error?: string
  fieldErrors?: FieldErrors
  success?: boolean
  /** Sheet row 60: what happened to each chosen permission, in plain English. */
  summary?: string[]
  /** True when everything chosen was saved (nothing skipped or refused). */
  allSaved?: boolean
} | null

// Sheet row 60: one or more permissions for one person. Skips permissions the
// person already has (or already doesn't, for Deny) and reports them, refuses
// Super-Admin-only keys (the database refuses them too), and writes one audit
// entry per permission saved.
export async function grantIndividualExceptionAction(
  _prev: ExceptionActionState,
  formData: FormData
): Promise<ExceptionActionState> {
  const userId = formData.get('user_id') as string
  const keys = formData.getAll('permissions').map(v => String(v))
  // Older form (single text field) still works.
  const single = (formData.get('permission') as string | null)?.trim()
  if (single) keys.push(single)
  const isEnabled = formData.get('is_enabled') === 'true'

  if (!userId) return invalid('user_id', 'Select a user.')
  if (!keys.some(k => k.trim())) return invalid('permissions', 'Choose at least one permission.')

  if (!isUuid(userId)) return invalid('user_id', 'Choose an active Champion or Gatekeeper.')

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller
  const supabase = caller.supabase

  const [{ data: target }, { data: catalog }, { data: effective }] = await Promise.all([
    supabase.from('profiles').select('id, role, is_active').eq('id', userId).maybeSingle(),
    supabase.from('permission_catalog').select('key, label, restricted_to'),
    supabase.rpc('list_effective_permissions', { p_user_id: userId }),
  ])
  if (!target || !target.is_active || !['champion', 'gatekeeper'].includes(target.role)) {
    return invalid('user_id', 'Choose an active Champion or Gatekeeper.')
  }

  const plan = planExceptionGrant(keys, isEnabled, catalog ?? [], (effective ?? []) as { permission: string; is_enabled: boolean }[])
  const failed: string[] = []
  for (const item of plan.toSave) {
    const { error } = await supabase
      .from('role_overrides')
      .upsert(
        { user_id: userId, permission: item.key, is_enabled: isEnabled, updated_by: caller.id },
        { onConflict: 'user_id,permission' }
      )
    if (error) { failed.push(`“${item.label}” (not saved)`); continue }
  }

  revalidatePath('/super-admin/permissions/exceptions')
  revalidatePath('/super-admin/permissions')
  const saved = { ...plan, toSave: plan.toSave.filter(t => !failed.some(f => f.startsWith(`“${t.label}”`))) }
  const summary = describeGrantPlan(saved, isEnabled)
  if (failed.length) summary.push(`Couldn’t save: ${failed.join(', ')}.`)
  if (!saved.toSave.length && (plan.skipped.length || plan.refused.length || failed.length)) {
    return { error: 'Nothing was changed.', summary }
  }
  return { success: true, summary, allSaved: !plan.skipped.length && !plan.refused.length && !failed.length }
}

export async function revokeIndividualExceptionAction(formData: FormData): Promise<PermissionSaveResult> {
  const overrideId = formData.get('override_id')
  if (!isUuid(overrideId)) return { error: BAD_REQUEST }

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller

  // Who and which permission come from the row itself (audited by the
  // database), not from the request.
  const { data: removed, error } = await caller.supabase.from('role_overrides').delete().eq('id', overrideId).select('id')
  if (error) return { error: SAVE_FAILED }
  if (!removed?.length) return { error: `This exception has already been removed. ${REFRESH}` }

  revalidatePath('/super-admin/permissions/exceptions')
  return { success: true }
}

// ── Story 9.3: Permission Groups ────────────────────────────────────────────

// fieldErrors: errors tied to a form field, shown next to it (sheet row 32).
export type GroupActionState = { error?: string; fieldErrors?: FieldErrors } | null

export async function createGroupAction(
  _prev: GroupActionState,
  formData: FormData
): Promise<GroupActionState> {
  const name = (formData.get('name') as string | null)?.trim()
  const description = (formData.get('description') as string | null)?.trim() || null

  if (!name) return invalid('name', 'Group name is required.')

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller

  const { data: group, error } = await caller.supabase
    .from('permission_groups')
    .insert({ name, description, created_by: caller.id })
    .select('id')
    .single()

  if (error) {
    if (error.code === '23505') return invalid('name', `A group named "${name}" already exists.`)
    return { error: 'The group couldn’t be created. Please try again.' }
  }

  revalidatePath('/super-admin/permissions/groups')
  redirect(`/super-admin/permissions/groups/${group.id}`)
}

// Goes back to the Groups tab once archived, so it only ever returns a failure.
export async function archiveGroupAction(formData: FormData): Promise<PermissionSaveResult> {
  const groupId = formData.get('group_id')
  if (!isUuid(groupId)) return { error: BAD_REQUEST }

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller

  const { data: archived, error } = await caller.supabase.from('permission_groups').update({ is_active: false }).eq('id', groupId).eq('is_active', true).select('id')
  if (error) return { error: SAVE_FAILED }
  if (!archived?.length) return { error: `This group has already been archived. ${REFRESH}` }

  revalidatePath('/super-admin/permissions/groups')
  redirect('/super-admin/permissions/groups')
}

export async function addGroupMemberAction(formData: FormData): Promise<PermissionSaveResult> {
  const groupId = formData.get('group_id')
  const userId = formData.get('user_id')
  if (!isUuid(groupId) || !isUuid(userId)) return { error: BAD_REQUEST }

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller

  const { error } = await caller.supabase
    .from('group_members')
    .insert({ group_id: groupId, user_id: userId, added_by: caller.id })
  if (error?.code === '23505') return { error: `This person is already in the group. ${REFRESH}` }
  if (error) return { error: SAVE_FAILED }

  revalidatePath(`/super-admin/permissions/groups/${groupId}`)
  return { success: true }
}

export async function removeGroupMemberAction(formData: FormData): Promise<PermissionSaveResult> {
  const groupId = formData.get('group_id')
  const userId = formData.get('user_id')
  if (!isUuid(groupId) || !isUuid(userId)) return { error: BAD_REQUEST }

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller

  const { data: removed, error } = await caller.supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .select('id')
  if (error) return { error: SAVE_FAILED }
  if (!removed?.length) return { error: `This person is no longer in the group. ${REFRESH}` }

  revalidatePath(`/super-admin/permissions/groups/${groupId}`)
  return { success: true }
}

// setting = 'allow' | 'deny' | 'unset'
export async function setGroupPermissionAction(formData: FormData): Promise<PermissionSaveResult> {
  const groupId = formData.get('group_id')
  const permission = formData.get('permission')
  const setting = formData.get('setting')
  if (!isUuid(groupId) || !isPermissionKey(permission)) return { error: BAD_REQUEST }
  if (setting !== 'allow' && setting !== 'deny' && setting !== 'unset') return { error: BAD_REQUEST }

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller
  const supabase = caller.supabase

  const { data: existing, error: readError } = await supabase
    .from('group_permissions')
    .select('id, is_enabled')
    .eq('group_id', groupId)
    .eq('permission', permission)
    .maybeSingle()
  if (readError) return { error: SAVE_FAILED }

  if (setting === 'unset') {
    if (!existing) return { success: true } // already not set
    const { data: removed, error } = await supabase.from('group_permissions').delete().eq('id', existing.id).select('id')
    if (error) return { error: SAVE_FAILED }
    if (!removed?.length) return { error: `This setting was changed by someone else. ${REFRESH}` }
  } else {
    if (existing && existing.is_enabled === (setting === 'allow')) return { success: true } // already at that setting
    const { error } = await supabase
      .from('group_permissions')
      .upsert(
        { group_id: groupId, permission, is_enabled: setting === 'allow', updated_by: caller.id },
        { onConflict: 'group_id,permission' }
      )
    if (error) return { error: SAVE_FAILED }
  }

  revalidatePath(`/super-admin/permissions/groups/${groupId}`)
  return { success: true }
}

// ── Permissions dashboard: quick user lookup widget ─────────────────────────

export type AssignableUserMatch = {
  id: string
  full_name: string
  role: 'champion' | 'gatekeeper'
  club_name: string | null
  allowed_count: number
  total_count: number
}

export async function searchAssignableUsersAction(query: string): Promise<AssignableUserMatch[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const guard = await requirePermissionManager()
  if (!guard.ok) {
    if (guard.reason === 'unauthenticated') redirect(await loginPath())
    return []
  }
  const supabase = guard.caller.supabase

  const { data: matches } = await supabase
    .from('profiles')
    .select('id, full_name, role, club:clubs!profiles_club_id_fkey(name)')
    .in('role', ['champion', 'gatekeeper'])
    .eq('is_active', true)
    .ilike('full_name', `%${trimmed}%`)
    .limit(5)

  if (!matches || matches.length === 0) return []

  const results: AssignableUserMatch[] = []
  for (const m of matches) {
    const club = Array.isArray(m.club) ? m.club[0] : m.club
    const { data: rows } = await supabase.rpc('list_effective_permissions', { p_user_id: m.id })
    const list = (rows ?? []) as { is_enabled: boolean }[]
    results.push({
      id: m.id,
      full_name: m.full_name,
      role: m.role as 'champion' | 'gatekeeper',
      club_name: club?.name ?? null,
      allowed_count: list.filter(r => r.is_enabled).length,
      total_count: list.length,
    })
  }
  return results
}

// ── People pickers: search on the server as you type (HMM-632) ──────────────
// Super Admins only (the same guard as every change here), read with their
// own client. Errors throw, so a picker can say it couldn't search instead
// of showing "nobody matches".

async function pickerCaller(): Promise<Caller> {
  const caller = await permissionManagerOrError()
  if ('error' in caller) throw new Error(caller.error)
  return caller
}

/** Active Champions and Gatekeepers whose name or email contains `query` (Add exception, Delegator). */
export async function searchPermissionPeopleAction(query: string): Promise<PickerPerson[]> {
  const caller = await pickerCaller()
  return searchActivePeople(caller.supabase, String(query ?? ''))
}

/** People who may cover this delegator (HMM-624 rule), matching `query`. Everyone until a delegator is picked. */
export async function searchDelegatesAction(delegatorId: string | null, query: string): Promise<PickerPerson[]> {
  const caller = await pickerCaller()
  if (!delegatorId) return searchActivePeople(caller.supabase, String(query ?? ''))
  if (!isUuid(delegatorId)) return []
  const { data: delegator } = await caller.supabase.from('profiles').select('id, role, club_id').eq('id', delegatorId).maybeSingle()
  if (!delegator) return []
  // Same role; same club unless a Super Admin (canCover in lib/delegation-rule.ts).
  if (delegator.role !== 'super_admin' && !delegator.club_id) return []
  return searchActivePeople(caller.supabase, String(query ?? ''), {
    roles: [delegator.role],
    clubIds: delegator.role === 'super_admin' ? undefined : [delegator.club_id as string],
    excludeIds: [delegator.id],
  })
}

/** Active Champions and Gatekeepers matching `query` who aren't in this group yet (Manage group → Add a member). */
export async function searchGroupCandidatesAction(groupId: string, query: string): Promise<PickerPerson[]> {
  const caller = await pickerCaller()
  if (!isUuid(groupId)) return []
  // Twice the usual number, so enough are left once members are taken out.
  const found = await searchActivePeople(caller.supabase, String(query ?? ''), { limit: PEOPLE_SEARCH_LIMIT * 2 })
  if (!found.length) return []
  const { data: members, error } = await caller.supabase.from('group_members').select('user_id').eq('group_id', groupId).in('user_id', found.map(p => p.id))
  if (error) throw new Error('Couldn’t search people.')
  const taken = new Set((members ?? []).map(m => m.user_id as string))
  return found.filter(p => !taken.has(p.id)).slice(0, PEOPLE_SEARCH_LIMIT)
}

// ── Story 9.4: Temporary Role Delegation ────────────────────────────────────

export type DelegationActionState = { error?: string; fieldErrors?: FieldErrors; success?: boolean } | null

export async function createDelegationAction(
  _prev: DelegationActionState,
  formData: FormData
): Promise<DelegationActionState> {
  const delegatorId = formData.get('delegator_id') as string
  const delegateId = formData.get('delegate_id') as string
  const startsAt = formData.get('starts_at') as string
  const endsAt = formData.get('ends_at') as string

  if (!delegatorId) return invalid('delegator_id', 'Select the delegator (the person going on leave).')
  if (!delegateId) return invalid('delegate_id', 'Select the delegate (the person covering).')
  if (delegatorId === delegateId) return invalid('delegate_id', 'Delegator and delegate must be different people.')
  if (!startsAt) return invalid('starts_at', 'Start date is required.')
  if (!endsAt) return invalid('ends_at', 'End date is required.')
  // Fix M: the dates mean Sri Lanka days — start at 00:00, end at 23:59:59
  // Sri Lanka time — not midnight UTC (05:30 in Sri Lanka, losing the last day).
  const startIso = orgDayStartIso(startsAt)
  const endIso = orgDayEndIso(endsAt)
  if (!startIso) return invalid('starts_at', 'Enter a valid start date.')
  if (!endIso) return invalid('ends_at', 'Enter a valid end date.')
  if (endsAt <= startsAt) return invalid('ends_at', 'End date must be after the start date.')
  if (!isUuid(delegatorId)) return invalid('delegator_id', 'Select the delegator (the person going on leave).')
  if (!isUuid(delegateId)) return invalid('delegate_id', 'Select the delegate (the person covering).')

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller

  // HMM-624: a Super Admin is covered only by another active Super Admin;
  // anyone else only by an active person with the same role in the same club.
  // The database checks the same rule (migration 20261230000010).
  const { data: people, error: peopleError } = await caller.supabase
    .from('profiles')
    .select('id, role, club_id, is_active')
    .in('id', [delegatorId, delegateId])
  if (peopleError) return { error: 'The delegation couldn’t be saved. Please try again.' }
  const found = (people ?? []) as DelegationParty[]
  const delegator = found.find(p => p.id === delegatorId)
  if (!delegator) return invalid('delegator_id', 'Select the delegator (the person going on leave).')
  const ruleError = delegationRuleError(delegator, found.find(p => p.id === delegateId) ?? null)
  if (ruleError) return invalid('delegate_id', ruleError)

  const { error } = await caller.supabase
    .from('role_delegations')
    .insert({ delegator_id: delegatorId, delegate_id: delegateId, starts_at: startIso, ends_at: endIso, created_by: caller.id })
  // The database refused the pair (someone was moved or deactivated meanwhile).
  if (error?.code === '23514') return invalid('delegate_id', coverRuleMessage(delegator.role))
  if (error) return { error: 'The delegation couldn’t be saved. Please try again.' }

  revalidatePath('/super-admin/permissions/delegations')
  return { success: true }
}

export async function endDelegationAction(formData: FormData): Promise<PermissionSaveResult> {
  const delegationId = formData.get('delegation_id')
  if (!isUuid(delegationId)) return { error: BAD_REQUEST }

  const caller = await permissionManagerOrError()
  if ('error' in caller) return caller

  // Only a delegation that hasn't already ended; ending it again changes nothing.
  const { data: ended, error } = await caller.supabase
    .from('role_delegations')
    .update({ ended_early_at: new Date().toISOString(), ended_reason: 'manual' })
    .eq('id', delegationId)
    .is('ended_early_at', null)
    .select('id')
  if (error) return { error: SAVE_FAILED }
  if (!ended?.length) return { error: `This delegation has already ended. ${REFRESH}` }

  revalidatePath('/super-admin/permissions/delegations')
  return { success: true }
}
