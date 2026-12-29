'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { writeAuditLog } from '@/lib/audit'
import { requireRole } from '@/lib/auth/guards.server'
import { loginPath } from '@/lib/login-redirect.server'

export type KeepDeactivatedState = { error?: string; done?: boolean }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// W4: someone paused with their club comes back when the club restarts.
// "Keep deactivated" turns that into a manual deactivation, so restarting the
// club leaves them off (they can still be reactivated by hand later).
export async function keepDeactivatedAction(
  _prev: KeepDeactivatedState,
  formData: FormData,
): Promise<KeepDeactivatedState> {
  const personId = formData.get('person_id') as string | null
  const guard = await requireRole(['super_admin'], 'Only Super Admins can do this.')
  if (!guard.ok) {
    if (guard.reason === 'unauthenticated') redirect(await loginPath())
    return { error: guard.message }
  }
  const { caller } = guard
  if (!UUID_RE.test(personId ?? '')) return { error: 'Person not found.' }

  const { data: person } = await caller.supabase
    .from('profiles')
    .select('id, role, is_active, deactivation_reason, deactivated_club_id')
    .eq('id', personId!)
    .maybeSingle()
  if (!person || (person.role !== 'champion' && person.role !== 'gatekeeper')) return { error: 'Person not found.' }
  if (person.is_active || person.deactivation_reason !== 'club_deactivated') {
    return { error: 'This only applies to someone paused with their club.' }
  }

  const { data: changed, error } = await caller.supabase
    .from('profiles')
    .update({ deactivation_reason: 'manual', deactivated_club_id: null })
    .eq('id', person.id)
    .eq('is_active', false)
    .eq('deactivation_reason', 'club_deactivated')
    .select('id')
  if (error || !changed?.length) return { error: 'That could not be saved. Please try again.' }

  await writeAuditLog({
    actorId: caller.id,
    action: `${person.role}.kept_deactivated`,
    entityType: person.role,
    entityId: person.id,
    details: { deactivation_reason: 'manual', club_id: person.deactivated_club_id },
  })

  const base = person.role === 'champion' ? '/super-admin/champions' : '/super-admin/gatekeepers'
  revalidatePath(base)
  revalidatePath(`${base}/${person.id}`)
  return { done: true }
}
