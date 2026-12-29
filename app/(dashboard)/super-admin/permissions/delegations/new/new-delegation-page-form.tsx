'use client'

import { useRouter } from 'next/navigation'
import { DelegationSheetForm } from './delegation-sheet-form'
import { FormCard } from '../../form-card'

export function NewDelegationPageForm({ hasPeople }: { hasPeople: boolean }) {
  const router = useRouter()
  return (
    <FormCard title="Create delegation" sub="Let one person borrow another person’s access for a set time.">
      <DelegationSheetForm hasPeople={hasPeople} onClose={() => router.push('/super-admin/permissions/delegations')} />
    </FormCard>
  )
}
