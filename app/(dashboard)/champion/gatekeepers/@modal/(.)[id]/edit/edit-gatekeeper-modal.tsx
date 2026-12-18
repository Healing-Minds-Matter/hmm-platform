'use client'

import { useRouter } from 'next/navigation'
import { ChampionSheet } from '@/components/champion-gatekeepers/panel-ui'
import { GatekeeperEditForm } from '../../../[id]/edit/gatekeeper-edit-form'

interface Gatekeeper {
  id: string
  full_name: string
  email: string
  phone: string | null
  preferred_language: string
  club_id: string
  version: number
}

export function EditGatekeeperModal({ gatekeeper, clubName }: { gatekeeper: Gatekeeper; clubName: string }) {
  const router = useRouter()
  const close = () => router.back()
  return (
    <ChampionSheet onClose={close}>
      <GatekeeperEditForm gatekeeper={gatekeeper} clubName={clubName} onClose={close} />
    </ChampionSheet>
  )
}
