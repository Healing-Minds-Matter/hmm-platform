'use client'

import { useRouter } from 'next/navigation'
import { NewExceptionForm, type PermissionOption } from './new-exception-form'
import { FormCard } from '../../form-card'

export function NewExceptionPageForm({ users, permissions }: { users: { id: string; full_name: string; role: string }[]; permissions: PermissionOption[] }) {
  const router = useRouter()
  return (
    <FormCard title="Add individual exception" sub="Allow or deny permissions for one named person.">
      <NewExceptionForm users={users} permissions={permissions} onClose={() => router.push('/super-admin/permissions/exceptions')} />
    </FormCard>
  )
}
