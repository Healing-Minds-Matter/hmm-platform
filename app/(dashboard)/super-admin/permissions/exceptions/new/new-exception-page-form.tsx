'use client'

import { useRouter } from 'next/navigation'
import { NewExceptionForm, type PermissionOption } from './new-exception-form'
import type { PersonOption, RoleDefault } from '@/lib/permission-form-view'
import { FormCard } from '../../form-card'

export function NewExceptionPageForm({ users, permissions, roleDefaults }: { users: PersonOption[]; permissions: PermissionOption[]; roleDefaults: RoleDefault[] | null }) {
  const router = useRouter()
  return (
    <FormCard title="Add individual exception" sub="Allow or deny permissions for one named person.">
      <NewExceptionForm users={users} permissions={permissions} roleDefaults={roleDefaults} onClose={() => router.push('/super-admin/permissions/exceptions')} />
    </FormCard>
  )
}
