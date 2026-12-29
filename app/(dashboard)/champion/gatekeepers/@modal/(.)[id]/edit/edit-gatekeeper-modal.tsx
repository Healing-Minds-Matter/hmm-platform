'use client'

import { useRouter } from 'next/navigation'
import type { PersonCertStatus } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'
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
  gatekeeper_code: string | null
  is_active: boolean
}

export function EditGatekeeperModal({ gatekeeper, status, clubName, canDeactivate }: { gatekeeper: Gatekeeper; status: PersonCertStatus; clubName: string; canDeactivate: boolean }) {
  const router = useRouter()
  const close = () => router.back()
  return (
    <ChampionSheet onClose={close}>
      <GatekeeperEditForm gatekeeper={gatekeeper} status={status} clubName={clubName} canDeactivate={canDeactivate} onClose={close} />
    </ChampionSheet>
  )
}
