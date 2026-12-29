import { notFound, redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { myGatekeeperPermissions } from '@/lib/champion/permissions.server'
import { NoPermissionPage } from '@/components/champion-gatekeepers/no-permission'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { personCertStatus } from '@/lib/cert-summary'
import { PanelPage } from '@/components/champion-gatekeepers/panel-ui'
import { GatekeeperEditForm } from './gatekeeper-edit-form'

export const metadata = { title: 'Edit Gatekeeper — HMM Champion' }

export default async function EditGatekeeperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: callerProfile } = await supabase
    .from('profiles')
    .select('club_id, clubs!profiles_club_id_fkey(name)')
    .eq('id', user.id)
    .single()
  if (!callerProfile?.club_id) redirect('/champion')

  const may = await myGatekeeperPermissions(supabase)
  if (!may.edit) return <NoPermissionPage form="edit" />

  const { data: gatekeeper } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, preferred_language, club_id, version, gatekeeper_code, is_active')
    .eq('id', id)
    .eq('role', 'gatekeeper')
    .eq('club_id', callerProfile.club_id)
    .single()

  if (!gatekeeper) notFound()

  // The status pill in the header.
  const { byHolder } = await loadCertSummary(supabase, [id])
  const status = personCertStatus(gatekeeper.is_active, byHolder.get(id))

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const club = callerProfile.clubs as any

  return (
    <PanelPage>
      <GatekeeperEditForm gatekeeper={gatekeeper} status={status} clubName={club?.name ?? 'Your Club'} canDeactivate={may.deactivate} />
    </PanelPage>
  )
}
