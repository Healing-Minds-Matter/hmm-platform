'use client'

import type { ComponentProps } from 'react'
import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import { ReactivateGatekeeperSheet } from '../../../[id]/reactivate/reactivate-gatekeeper-sheet'

type Props = Omit<ComponentProps<typeof ReactivateGatekeeperSheet>, 'onClose'>

export function ReactivateGatekeeperModal(props: Props) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={560}>
      <ReactivateGatekeeperSheet {...props} onClose={close} />
    </ModalOverlay>
  )
}
