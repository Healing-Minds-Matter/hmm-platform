'use client'

import { useRouter } from 'next/navigation'
import { NewExceptionForm, type PermissionOption } from './new-exception-form'
import type { RoleDefault } from '@/lib/permission-form-view'
import { FormCard } from '../../form-card'

export function NewExceptionPageForm({ hasPeople, permissions, roleDefaults }: { hasPeople: boolean; permissions: PermissionOption[]; roleDefaults: RoleDefault[] | null }) {
  const router = useRouter()
  return (
    <FormCard title="Add individual exception" sub="Allow or deny permissions for one named person.">
      <NewExceptionForm hasPeople={hasPeople} permissions={permissions} roleDefaults={roleDefaults} onClose={() => router.push('/super-admin/permissions/exceptions')} />
    </FormCard>
  )
}
