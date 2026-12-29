'use client'

import { useRouter } from 'next/navigation'
import { CreateResourceForm } from '../../create-resource-form'
import { ResourceSheetModal } from '../../resource-sheet'
import type { ResourceCategory } from '@/lib/resource-categories'

// Add Resource, opened from the list: the redesigned side sheet (HMM-340).
export function NewResourceModal({ categories }: { categories: ResourceCategory[] }) {
  const router = useRouter()
  const close = () => router.back()
  const saved = () => { router.back(); router.refresh() }

  return (
    <ResourceSheetModal onClose={close}>
      <CreateResourceForm categories={categories} onClose={close} onSaved={saved} />
    </ResourceSheetModal>
  )
}
