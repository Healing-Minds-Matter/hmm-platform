'use client'

import { useRouter } from 'next/navigation'
import { DelegationSheetForm } from './delegation-sheet-form'
import { FormCard } from '../../form-card'

export function NewDelegationPageForm({ users }: { users: { id: string; full_name: string; role: string; club_id: string | null }[] }) {
  const router = useRouter()
  return (
    <FormCard title="Create delegation" sub="Let one person borrow another person’s access for a set time.">
      <DelegationSheetForm users={users} onClose={() => router.push('/super-admin/permissions/delegations')} />
    </FormCard>
  )
}
