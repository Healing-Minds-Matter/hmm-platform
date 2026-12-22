import 'server-only'
import { writeAuditLog } from '@/lib/audit'
import type { Caller } from '@/lib/auth/guards.server'

// The Champion permissions a Super Admin can switch off on the Permissions
// screen, checked in the server actions (HMM-544). Adding, importing and
// inviting Gatekeepers use the service role, which skips the database rules,
// so for those this check is the only lock. For edits, deactivation and events
// the database applies the same rule (20261222000000_enforce_champion_permissions.sql).
export const GATEKEEPER_PERMISSIONS = {
  add: 'manage_gatekeepers_add',
  bulkImport: 'bulk_import_gatekeepers',
  edit: 'edit_gatekeeper_profiles',
  /** Deactivate and reactivate. */
  deactivate: 'deactivate_gatekeepers',
} as const

/** Creating, editing and cancelling every kind of Champion event. The key is a stored name shared with the mobile app. */
export const SCHEDULE_EVENTS_PERMISSION = 'schedule_qpr_sessions'

type PermissionCaller = { id: string; role: string | null; supabase: Pick<Caller['supabase'], 'rpc'> }

type Attempt = {
  /** Any one of these is enough. */
  anyOf: readonly string[]
  /** Finishes "You don't have permission to …", e.g. "edit Gatekeepers". */
  doing: string
  entityType: string
  entityId?: string
}

/**
 * Super Admins always pass. A Champion needs one of the permissions, resolved
 * by the database's cert_can: individual exception, then group (deny wins),
 * then role default, plus access borrowed through an active delegation; nothing
 * set means no access. Anyone else is refused.
 *
 * `caller.supabase` must be the caller's own client: cert_can is always true
 * for the service role. A refused attempt is recorded in the audit log.
 */
export async function requirePermission(caller: PermissionCaller, attempt: Attempt): Promise<{ ok: true } | { ok: false; message: string }> {
  if (caller.role === 'super_admin') return { ok: true }
  if (caller.role === 'champion') {
    for (const permission of attempt.anyOf) {
      const { data, error } = await caller.supabase.rpc('cert_can', { p_permission: permission })
      if (error) return { ok: false, message: 'We couldn’t check your permissions right now. Please try again.' }
      if (data === true) return { ok: true }
    }
  }
  try {
    await writeAuditLog({
      actorId: caller.id,
      action: 'access.refused',
      entityType: attempt.entityType,
      entityId: attempt.entityId,
      details: { attempted: attempt.doing, permissions: attempt.anyOf },
    })
  } catch (err) {
    // The refusal stands even if it can't be recorded.
    console.error('access.refused audit entry failed', err instanceof Error ? err.name : 'unknown error')
  }
  return { ok: false, message: `You don't have permission to ${attempt.doing}.` }
}
