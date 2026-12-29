import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Records an audit entry. The user's change has already happened by the time
 * this runs, so a failed write is logged (never thrown) — but it must not go
 * unnoticed (HMM-635). The log carries the action and entity type only, no
 * personal data.
 */
export async function writeAuditLog({
  actorId,
  action,
  entityType,
  entityId,
  details,
}: {
  actorId?: string
  action: string
  entityType: string
  entityId?: string
  details?: Record<string, unknown>
}) {
  try {
    const admin = createAdminClient()
    const { error } = await admin.from('audit_logs').insert({
      actor_id: actorId ?? null,
      action,
      entity_type: entityType,
      entity_id: entityId ?? null,
      details: details ?? null,
    })
    if (error) logAuditFailure(action, entityType, error.code ?? 'unknown')
  } catch {
    logAuditFailure(action, entityType, 'exception')
  }
}

function logAuditFailure(action: string, entityType: string, code: string) {
  console.error('[audit] audit log write failed', { action, entityType, code })
}
