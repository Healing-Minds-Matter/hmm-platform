import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { writeAuditLog } from '@/lib/audit'
import {
  DELEGATION_ACTIVATED,
  DELEGATION_EXPIRED,
  dueDelegationEvents,
  loggedKey,
  lookbackStart,
  type DelegationForEvents,
} from '@/lib/delegations-events'

// Moved out of actions/permissions.ts (Security Finding 5): every export of a
// 'use server' file is a public endpoint, and this one took the audit actor
// as an argument and used the service-role key with no sign-in check, so
// anyone could end delegations and write audit entries in someone else's
// name. As a plain server-only module it can only be called by the server
// actions that deactivate people, after their own guards, with the real caller.

/**
 * Called from deactivation flows (champions.ts, clubs.ts cascade) so any
 * delegation where the deactivated user is the delegator ends immediately
 * and gets an audit trail — the access itself already vanishes on the next
 * live check via v_active_role_delegations' is_active predicate; this only
 * concerns the recorded end-reason and audit log.
 */
export async function endDelegationsForDeactivatedUser(delegatorUserId: string, actorId: string) {
  const admin = createAdminClient()

  const { data: ended } = await admin
    .from('role_delegations')
    .update({ ended_early_at: new Date().toISOString(), ended_reason: 'delegator_deactivated' })
    .eq('delegator_id', delegatorUserId)
    .is('ended_early_at', null)
    .gt('ends_at', new Date().toISOString())
    .select('id, delegate_id, starts_at, ends_at')

  if (!ended || ended.length === 0) return

  // Story 9.4 Sc05: the role delegated, as for every other delegation entry.
  const { data: delegator } = await admin.from('profiles').select('role').eq('id', delegatorUserId).maybeSingle()

  await writeAuditLog({
    actorId,
    action: 'role_delegation.ended_delegator_deactivated',
    entityType: 'profile',
    entityId: delegatorUserId,
    details: {
      ended_delegation_ids: ended.map(d => d.id),
      delegate_ids: ended.map(d => d.delegate_id),
      delegator_id: delegatorUserId,
      role_delegated: delegator?.role ?? null,
      periods: ended.map(d => ({ id: d.id, starts_at: d.starts_at, ends_at: d.ends_at })),
    },
  })
}

/**
 * HMM-624: a delegation only joins people with the same role in the same club.
 * Called after a Champion or Gatekeeper is moved to another club (edit, or
 * reactivation into a different club): every delegation that hasn't ended,
 * where they are the delegator OR the delegate, ends now, with one audit entry
 * per delegation. The reason is left empty (the screens show "Ended early"),
 * so the database's "ended manually" entry isn't written with no actor.
 */
export async function endDelegationsForMovedUser(userId: string, actorId: string) {
  const admin = createAdminClient()
  const now = new Date().toISOString()

  const ended: { id: string; delegator_id: string; delegate_id: string; starts_at: string; ends_at: string }[] = []
  for (const side of ['delegator_id', 'delegate_id'] as const) {
    const { data } = await admin
      .from('role_delegations')
      .update({ ended_early_at: now, ended_reason: null })
      .eq(side, userId)
      .is('ended_early_at', null)
      .gt('ends_at', now)
      .select('id, delegator_id, delegate_id, starts_at, ends_at')
    ended.push(...((data ?? []) as typeof ended))
  }
  if (ended.length === 0) return

  const { data: person } = await admin.from('profiles').select('role, club_id').eq('id', userId).maybeSingle()

  for (const d of ended) {
    await writeAuditLog({
      actorId,
      action: 'role_delegation.ended_club_or_role_changed',
      entityType: 'role_delegation',
      entityId: d.id,
      details: {
        delegator_id: d.delegator_id,
        delegate_id: d.delegate_id,
        starts_at: d.starts_at,
        ends_at: d.ends_at,
        role_delegated: d.delegator_id === userId ? (person?.role ?? null) : null,
        moved_user_id: userId,
        new_club_id: person?.club_id ?? null,
      },
    })
  }
}

/**
 * Story 9.4 Scenario 05: writes the "activated" (start reached) and "expired"
 * (end reached) audit entries that are due, once each. Called by the daily
 * cron (app/api/cron/delegation-events); safe to run again at any time — an
 * entry that already exists is never written twice. Access is not changed
 * here: it is computed from the dates on every check.
 *
 * The actor is empty (shown as "—"/System): nobody clicked anything.
 */
export async function logDelegationTimeEvents(now = new Date()): Promise<{ activated: number; expired: number }> {
  const admin = createAdminClient()
  const nowIso = now.toISOString()
  const sinceIso = lookbackStart(now).toISOString()

  // Delegations that started, were created or ended within the lookback window.
  const { data: rows, error } = await admin
    .from('role_delegations')
    .select('id, delegator_id, delegate_id, starts_at, ends_at, ended_early_at, created_at, delegator:profiles!role_delegations_delegator_id_fkey(role, is_active)')
    .lte('starts_at', nowIso)
    .or(`starts_at.gte.${sinceIso},ends_at.gte.${sinceIso},created_at.gte.${sinceIso}`)
  if (error) throw new Error(`delegations: ${error.message}`)

  const delegations = (rows ?? []).map(r => ({
    ...r,
    delegator: Array.isArray(r.delegator) ? (r.delegator[0] ?? null) : r.delegator,
  })) as DelegationForEvents[]
  if (delegations.length === 0) return { activated: 0, expired: 0 }

  const { data: logged, error: loggedError } = await admin
    .from('audit_logs')
    .select('entity_id, action')
    .eq('entity_type', 'role_delegation')
    .in('action', [DELEGATION_ACTIVATED, DELEGATION_EXPIRED])
    .in('entity_id', delegations.map(d => d.id))
  if (loggedError) throw new Error(`audit lookup: ${loggedError.message}`)

  const already = new Set((logged ?? []).map(l => loggedKey(l.entity_id as string, l.action as string)))
  const due = dueDelegationEvents(delegations, already, now)
  if (due.length === 0) return { activated: 0, expired: 0 }

  const { error: insertError } = await admin
    .from('audit_logs')
    .insert(due.map(e => ({ actor_id: null, action: e.action, entity_type: e.entity_type, entity_id: e.entity_id, details: e.details })))
  if (insertError) throw new Error(`audit insert: ${insertError.message}`)

  return {
    activated: due.filter(e => e.action === DELEGATION_ACTIVATED).length,
    expired: due.filter(e => e.action === DELEGATION_EXPIRED).length,
  }
}
