// Story 9.4 Scenario 05: delegation "activated" (start reached) and "expired"
// (end reached) audit entries. These happen by the clock, not by a click, so a
// daily job (app/api/cron/delegation-events) writes them after the fact.
//
// Pure planning step, shared by the job and its tests. Access itself is not
// touched: it is still computed from the dates (v_active_role_delegations).
// This only decides which entries to write, and never the same one twice.

export const DELEGATION_ACTIVATED = 'role_delegation.activated'
export const DELEGATION_EXPIRED = 'role_delegation.expired'
export type DelegationTimedAction = typeof DELEGATION_ACTIVATED | typeof DELEGATION_EXPIRED

/** How far back a run looks, so a missed day (or a few) is caught up on the next run. */
export const DELEGATION_EVENT_LOOKBACK_DAYS = 7

export type DelegationForEvents = {
  id: string
  delegator_id: string
  delegate_id: string
  starts_at: string
  ends_at: string
  ended_early_at: string | null
  created_at: string
  /** The delegator's profile now: the role delegated, and whether they are still active. */
  delegator: { role: string; is_active: boolean } | null
}

export type DelegationEventEntry = {
  action: DelegationTimedAction
  entity_type: 'role_delegation'
  entity_id: string
  details: {
    event: 'activated' | 'expired'
    delegator_id: string
    delegate_id: string
    role_delegated: string | null
    starts_at: string
    ends_at: string
    /** When the delegation actually started or expired (the entry itself is written later). */
    occurred_at: string
  }
}

/** Key for "this delegation already has this entry". */
export const loggedKey = (delegationId: string, action: string) => `${delegationId}|${action}`

const ms = (iso: string) => new Date(iso).getTime()

/** Start of the window a run looks at. */
export function lookbackStart(now: Date, days = DELEGATION_EVENT_LOOKBACK_DAYS): Date {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
}

/**
 * The activated / expired entries due at `now`, oldest first, minus any already
 * logged. Rules:
 * - Activated: the period has begun (at its start date, or when it was created
 *   if that was later), it was not ended before then, and it was ever in force.
 * - Expired: the end date has passed and it ran to the end (not ended early —
 *   those already have an "ended manually" or "delegator deactivated" entry).
 * - A delegation whose delegator is no longer active and that was never ended
 *   is skipped: its borrowed access stopped when the delegator was deactivated,
 *   at a time we can't tell, so neither event can be stated truthfully.
 * - Only events within the lookback window, so the first run doesn't fill the
 *   history with old delegations.
 */
export function dueDelegationEvents(
  rows: DelegationForEvents[],
  alreadyLogged: Set<string>,
  now: Date,
  lookbackDays = DELEGATION_EVENT_LOOKBACK_DAYS,
): DelegationEventEntry[] {
  const nowMs = now.getTime()
  const sinceMs = lookbackStart(now, lookbackDays).getTime()
  const due: DelegationEventEntry[] = []

  for (const d of rows) {
    const startMs = ms(d.starts_at)
    const endMs = ms(d.ends_at)
    const createdMs = ms(d.created_at)
    const endedEarlyMs = d.ended_early_at ? ms(d.ended_early_at) : null
    if ([startMs, endMs, createdMs].some(Number.isNaN)) continue
    // Never ended, but the delegator is gone: when access stopped is unknown.
    if (endedEarlyMs === null && !d.delegator?.is_active) continue

    const base = {
      delegator_id: d.delegator_id,
      delegate_id: d.delegate_id,
      role_delegated: d.delegator?.role ?? null,
      starts_at: d.starts_at,
      ends_at: d.ends_at,
    }

    // When it came into force: its start, or its creation if it was created mid-period.
    const activatedMs = Math.max(startMs, createdMs)
    const wasInForce = activatedMs < endMs && (endedEarlyMs === null || endedEarlyMs > activatedMs)

    if (wasInForce && activatedMs <= nowMs && activatedMs >= sinceMs && !alreadyLogged.has(loggedKey(d.id, DELEGATION_ACTIVATED))) {
      due.push({
        action: DELEGATION_ACTIVATED,
        entity_type: 'role_delegation',
        entity_id: d.id,
        details: { event: 'activated', ...base, occurred_at: new Date(activatedMs).toISOString() },
      })
    }

    if (wasInForce && endedEarlyMs === null && endMs <= nowMs && endMs >= sinceMs && !alreadyLogged.has(loggedKey(d.id, DELEGATION_EXPIRED))) {
      due.push({
        action: DELEGATION_EXPIRED,
        entity_type: 'role_delegation',
        entity_id: d.id,
        details: { event: 'expired', ...base, occurred_at: d.ends_at },
      })
    }
  }

  return due.sort((a, b) => ms(a.details.occurred_at) - ms(b.details.occurred_at))
}
