'use client'

import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import { AddGatekeeperSheet, type Champion, type Club } from '../../add-gatekeeper-sheet'
import type { AwardableType } from '@/lib/certifications.server'

export function NewGatekeeperModal({ clubs, champions, certTypes }: { clubs: Club[]; champions: Champion[]; certTypes: AwardableType[] | null }) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={560}>
      <AddGatekeeperSheet clubs={clubs} champions={champions} certTypes={certTypes} onClose={close} />
    </ModalOverlay>
  )
}
