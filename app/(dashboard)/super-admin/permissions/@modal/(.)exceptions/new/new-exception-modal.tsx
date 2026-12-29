'use client'

import { useRouter } from 'next/navigation'
import { SideSheet } from '@/components/hmm/side-sheet'
import { NewExceptionForm, type PermissionOption } from '../../../exceptions/new/new-exception-form'
import type { RoleDefault } from '@/lib/permission-form-view'
import { P } from '../../../perm-ui'

export function NewExceptionModal({ hasPeople, permissions, roleDefaults }: { hasPeople: boolean; permissions: PermissionOption[]; roleDefaults: RoleDefault[] | null }) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <SideSheet title="Add individual exception" sub="Allow or deny permissions for one named person." badge={P.key} onClose={close}>
      <NewExceptionForm hasPeople={hasPeople} permissions={permissions} roleDefaults={roleDefaults} onClose={close} />
    </SideSheet>
  )
}
