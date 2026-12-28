'use client'

import type { ComponentProps } from 'react'
import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import { GatekeeperEditForm } from '../../../[id]/edit/gatekeeper-edit-form'

type Props = Omit<ComponentProps<typeof GatekeeperEditForm>, 'onClose'>

export function EditGatekeeperModal(props: Props) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={560}>
      <GatekeeperEditForm {...props} onClose={close} />
    </ModalOverlay>
  )
}
