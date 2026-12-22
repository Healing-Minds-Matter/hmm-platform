'use client'

import { useRouter } from 'next/navigation'
import { ChampionSheet } from '@/components/champion-gatekeepers/panel-ui'
import { CreateGatekeeperForm } from '../../create-gatekeeper-form'
import type { AwardableType } from '@/lib/certifications.server'

export function NewGatekeeperModal({ clubName, certTypes, canAdd, canImport }: { clubName: string; certTypes: AwardableType[] | null; canAdd: boolean; canImport: boolean }) {
  const router = useRouter()
  const close = () => router.back()
  return (
    <ChampionSheet onClose={close}>
      <CreateGatekeeperForm clubName={clubName} redirectPath="/champion/gatekeepers" onClose={close} certTypes={certTypes} canAdd={canAdd} canImport={canImport} />
    </ChampionSheet>
  )
}
