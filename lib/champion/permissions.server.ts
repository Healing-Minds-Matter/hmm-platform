import 'server-only'
import { GATEKEEPER_PERMISSIONS, SCHEDULE_EVENTS_PERMISSION } from '@/lib/auth/permissions.server'
import { certCan } from '@/lib/certifications.server'

// What the signed-in Champion may do, to decide which buttons and forms to
// show (HMM-551). Tidiness only: the server actions and the database check the
// same permissions again (HMM-544). Reading them here records nothing;
// requirePermission would add a refused attempt to the audit log. If a
// permission can't be read, it counts as off.
//
// `supabase` must be the Champion's own client: cert_can is always true for
// the service role.
type ServerClient = Parameters<typeof certCan>[0]

export type GatekeeperPermissions = {
  add: boolean
  bulkImport: boolean
  edit: boolean
  /** Deactivate and reactivate. */
  deactivate: boolean
}

export async function myGatekeeperPermissions(supabase: ServerClient): Promise<GatekeeperPermissions> {
  const [add, bulkImport, edit, deactivate] = await Promise.all([
    certCan(supabase, GATEKEEPER_PERMISSIONS.add),
    certCan(supabase, GATEKEEPER_PERMISSIONS.bulkImport),
    certCan(supabase, GATEKEEPER_PERMISSIONS.edit),
    certCan(supabase, GATEKEEPER_PERMISSIONS.deactivate),
  ])
  return { add, bulkImport, edit, deactivate }
}

/** Creating, editing and cancelling every kind of Champion event. */
export function mayScheduleEvents(supabase: ServerClient): Promise<boolean> {
  return certCan(supabase, SCHEDULE_EVENTS_PERMISSION)
}
