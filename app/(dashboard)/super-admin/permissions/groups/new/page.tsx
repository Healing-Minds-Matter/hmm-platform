'use client'

import { useRouter } from 'next/navigation'
import { NewGroupForm } from './new-group-form'
import { FormCard } from '../../form-card'

export default function NewGroupPage() {
  const router = useRouter()
  return (
    <FormCard title="Create group" sub="Give a set of people the same extra (or reduced) access.">
      <NewGroupForm onClose={() => router.push('/super-admin/permissions/groups')} />
    </FormCard>
  )
}
