'use client'

import { useRouter } from 'next/navigation'
import { SideSheet } from '@/components/hmm/side-sheet'
import { NewExceptionForm, type PermissionOption } from '../../../exceptions/new/new-exception-form'
import { P } from '../../../perm-ui'

interface UserOption {
  id: string
  full_name: string
  role: string
}

export function NewExceptionModal({ users, permissions }: { users: UserOption[]; permissions: PermissionOption[] }) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <SideSheet title="Add individual exception" sub="Allow or deny permissions for one named person." badge={P.key} onClose={close}>
      <NewExceptionForm users={users} permissions={permissions} onClose={close} />
    </SideSheet>
  )
}
