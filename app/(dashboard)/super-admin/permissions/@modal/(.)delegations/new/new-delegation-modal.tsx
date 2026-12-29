'use client'

import { useRouter } from 'next/navigation'
import { SideSheet } from '@/components/hmm/side-sheet'
import { DelegationSheetForm } from '../../../delegations/new/delegation-sheet-form'
import { P } from '../../../perm-ui'

export function NewDelegationModal({ hasPeople }: { hasPeople: boolean }) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <SideSheet title="Create delegation" sub="Let one person borrow another person’s access for a set time." badge={P.swap} onClose={close}>
      <DelegationSheetForm hasPeople={hasPeople} onClose={close} />
    </SideSheet>
  )
}
