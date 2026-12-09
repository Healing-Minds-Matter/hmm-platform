'use client'

// Add / Edit Resource opened directly (a link or a reload, not from the
// list): the same sheet, shown as a card on the page (HMM-340).

import { CreateResourceForm } from './create-resource-form'
import { EditResourceForm, type ResourceValues } from './resource-form'
import { StandaloneSheet } from './resource-sheet'
import type { ResourceCategory } from '@/lib/resource-categories'

export function StandaloneCreate({ categories }: { categories: ResourceCategory[] }) {
  return <StandaloneSheet><CreateResourceForm categories={categories} /></StandaloneSheet>
}

export function StandaloneEdit({ resource, categories }: { resource: ResourceValues; categories: ResourceCategory[] }) {
  return <StandaloneSheet><EditResourceForm resource={resource} categories={categories} /></StandaloneSheet>
}
