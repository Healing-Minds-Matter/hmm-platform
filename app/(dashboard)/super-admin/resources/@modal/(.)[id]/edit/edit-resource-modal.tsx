'use client'

import { useRouter } from 'next/navigation'
import { EditResourceForm, type ResourceValues } from '../../../resource-form'
import { ResourceSheetModal } from '../../../resource-sheet'
import type { ResourceCategory } from '@/lib/resource-categories'

// Edit Resource, opened from the list or the detail page: the redesigned
// side sheet (HMM-340). After saving, the page under it reloads its data.
export function EditResourceModal({ resource, categories }: { resource: ResourceValues; categories: ResourceCategory[] }) {
  const router = useRouter()
  const close = () => router.back()
  const saved = () => { router.back(); router.refresh() }

  return (
    <ResourceSheetModal onClose={close}>
      <EditResourceForm resource={resource} categories={categories} onClose={close} onSaved={saved} />
    </ResourceSheetModal>
  )
}
