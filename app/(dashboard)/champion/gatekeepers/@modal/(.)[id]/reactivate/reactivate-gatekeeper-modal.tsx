'use client'

import { useRouter } from 'next/navigation'
import { ChampionSheet } from '@/components/champion-gatekeepers/panel-ui'
import { ReactivateGatekeeperForm } from '../../../[id]/reactivate/reactivate-gatekeeper-form'

interface Gatekeeper { id: string; full_name: string; email: string; gatekeeper_code: string | null; club_id: string | null }
interface Club { id: string; name: string; is_active?: boolean }

export function ReactivateGatekeeperModal({
  gatekeeper,
  currentClub,
  activeClubs,
}: {
  gatekeeper: Gatekeeper
  currentClub: Club | null
  activeClubs: Club[]
}) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <ChampionSheet onClose={close}>
      <ReactivateGatekeeperForm gatekeeper={gatekeeper} currentClub={currentClub} activeClubs={activeClubs} onClose={close} />
    </ChampionSheet>
  )
}
