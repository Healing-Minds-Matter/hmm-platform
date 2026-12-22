import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { awardableTypes } from '@/lib/certifications.server'
import { PanelPage } from '@/components/champion-gatekeepers/panel-ui'
import { CreateGatekeeperForm } from '../create-gatekeeper-form'

export const metadata = { title: 'Add Gatekeeper — HMM Champion' }

export default async function NewGatekeeperPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase
    .from('profiles')
    .select('club_id, clubs!profiles_club_id_fkey(name)')
    .eq('id', user.id)
    .single()

  if (!profile?.club_id) redirect('/champion')

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const club = profile.clubs as any
  const certTypes = await awardableTypes(supabase)

  return (
    <PanelPage>
      <CreateGatekeeperForm
        clubName={club?.name ?? 'Your Club'}
        redirectPath="/champion/gatekeepers"
        certTypes={certTypes}
      />
    </PanelPage>
  )
}
