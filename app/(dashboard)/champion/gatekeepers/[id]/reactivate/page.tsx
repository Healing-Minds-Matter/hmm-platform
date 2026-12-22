import { notFound, redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { myGatekeeperPermissions } from '@/lib/champion/permissions.server'
import { NoPermissionPage } from '@/components/champion-gatekeepers/no-permission'
import { PanelPage } from '@/components/champion-gatekeepers/panel-ui'
import { AlreadyActive } from './already-active'
import { ReactivateGatekeeperForm } from './reactivate-gatekeeper-form'

export const metadata = { title: 'Reactivate Gatekeeper — HMM Champion' }

export default async function ChampionReactivateGatekeeperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: callerProfile } = await supabase
    .from('profiles')
    .select('club_id, clubs!profiles_club_id_fkey(id, name, is_active)')
    .eq('id', user.id)
    .single()
  if (!callerProfile?.club_id) redirect('/champion')
  if (!(await myGatekeeperPermissions(supabase)).deactivate) return <NoPermissionPage form="reactivate" />

  const { data: gatekeeper } = await supabase
    .from('profiles')
    .select('id, full_name, email, gatekeeper_code, club_id, is_active')
    .eq('id', id)
    .eq('role', 'gatekeeper')
    .eq('club_id', callerProfile.club_id)
    .single()

  if (!gatekeeper) notFound()
  if (gatekeeper.is_active) {
    return (
      <PanelPage>
        <AlreadyActive id={gatekeeper.id} name={gatekeeper.full_name} />
      </PanelPage>
    )
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ownClub = callerProfile.clubs as any

  return (
    <PanelPage>
      <ReactivateGatekeeperForm
        gatekeeper={{ id: gatekeeper.id, full_name: gatekeeper.full_name, email: gatekeeper.email, gatekeeper_code: gatekeeper.gatekeeper_code, club_id: gatekeeper.club_id }}
        currentClub={ownClub}
        activeClubs={ownClub ? [ownClub] : []}
      />
    </PanelPage>
  )
}
