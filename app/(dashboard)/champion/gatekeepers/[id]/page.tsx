import { loginPath } from '@/lib/login-redirect.server'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { myGatekeeperPermissions } from '@/lib/champion/permissions.server'
import { CertificatesSection } from '@/components/certifications/certificates-section'
import { GatekeeperStatusControls } from './gatekeeper-status-controls'
import { ResendInviteButton } from '@/app/(dashboard)/super-admin/gatekeepers/[id]/resend-invite-button'
import { hasSignedIn } from '@/lib/account-setup.server'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { personCertStatus } from '@/lib/cert-summary'
import { todayDateString } from '@/lib/org-date'
import { EditGatekeeperLink, GatekeeperDetail } from '@/components/champion-gatekeepers/gatekeeper-detail'
import { certCan } from '@/lib/certifications.server'
import { CERT_VIEW_PERMISSION } from '@/lib/cert-view'

export const metadata = { title: 'Gatekeeper Details — HMM Champion' }

export default async function ChampionGatekeeperDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ renew?: string }> }) {
  const { id } = await params
  const { renew } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: callerProfile } = await supabase.from('profiles').select('club_id, full_name, email, clubs!profiles_club_id_fkey(name)').eq('id', user.id).single()
  if (!callerProfile?.club_id) redirect('/champion')


  const { data: gatekeeper } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, gatekeeper_code, is_active, deactivation_reason, club_id, preferred_language')
    .eq('id', id)
    .eq('role', 'gatekeeper')
    .eq('club_id', callerProfile.club_id)
    .single()

  if (!gatekeeper) notFound()

  // Buttons for actions the Champion has no permission for are left out (HMM-551).
  const [may, mayViewCerts] = await Promise.all([myGatekeeperPermissions(supabase), certCan(supabase, CERT_VIEW_PERMISSION)])
  // Review Finding 2: an invite can only be resent before first sign-in.
  // Whoever may add or import Gatekeepers may resend it (HMM-544).
  const canResendInvite = (may.add || may.bulkImport) && gatekeeper.is_active && !(await hasSignedIn(id).catch(() => true))

  // HMM-634: without permission to view certifications the page says so (the database would return none).
  const summary = mayViewCerts ? await loadCertSummary(supabase) : { byHolder: new Map(), types: [] }
  const certs = summary.byHolder.get(gatekeeper.id) ?? []
  const status = personCertStatus(gatekeeper.is_active, summary.byHolder.get(gatekeeper.id))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const club = callerProfile.clubs as any

  return (
    <GatekeeperDetail
      gatekeeper={gatekeeper}
      status={status}
      mayViewCerts={mayViewCerts}
      certs={certs}
      types={new Map(summary.types.map(t => [t.id, t]))}
      today={todayDateString()}
      clubName={club?.name ?? null}
      champion={{ full_name: callerProfile.full_name, email: callerProfile.email }}
      actions={(
        <>
          {may.edit && gatekeeper.is_active && <EditGatekeeperLink id={id} />}
          {canResendInvite && <ResendInviteButton gatekeeperId={id} />}
          {may.deactivate && <GatekeeperStatusControls gatekeeperId={id} isActive={gatekeeper.is_active} />}
        </>
      )}
      certificates={<CertificatesSection holderId={id} holderName={gatekeeper.full_name} openRenew={renew} theme="hmm" />}
    />
  )
}
