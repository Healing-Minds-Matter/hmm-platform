import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { myGatekeeperPermissions } from '@/lib/champion/permissions.server'
import { NoPermissionSheet } from '@/components/champion-gatekeepers/no-permission'
import { awardableTypes } from '@/lib/certifications.server'
import { NewGatekeeperModal } from './new-gatekeeper-modal'

// Tab title while this sheet is open (as HMM-508 on Super Admin).
export const metadata = { title: 'Add Gatekeeper — HMM Champion' }

export default async function InterceptedNewGatekeeperPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase
    .from('profiles')
    .select('club_id, clubs!profiles_club_id_fkey(name)')
    .eq('id', user.id)
    .single()

  if (!profile?.club_id) return null

  const may = await myGatekeeperPermissions(supabase)
  if (!may.add && !may.bulkImport) return <NoPermissionSheet form="add" />

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const club = profile.clubs as any
  const certTypes = await awardableTypes(supabase)

  return <NewGatekeeperModal clubName={club?.name ?? 'Your Club'} certTypes={certTypes} canAdd={may.add} canImport={may.bulkImport} />
}
