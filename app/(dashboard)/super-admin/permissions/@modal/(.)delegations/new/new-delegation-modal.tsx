'use client'

import { useRouter } from 'next/navigation'
import { SideSheet } from '@/components/hmm/side-sheet'
import { DelegationSheetForm } from '../../../delegations/new/delegation-sheet-form'
import { P } from '../../../perm-ui'

interface UserOption {
  id: string
  full_name: string
  role: string
  club_id: string | null
}

export function NewDelegationModal({ users }: { users: UserOption[] }) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <SideSheet title="Create delegation" sub="Let one person borrow another person’s access for a set time." badge={P.swap} onClose={close}>
      <DelegationSheetForm users={users} onClose={close} />
    </SideSheet>
  )
}
