import { loadResourceCategories } from '@/lib/resource-categories.server'
import { NewResourceModal } from './new-resource-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Create Resource — HMM Super Admin' }

export default async function InterceptedNewResourcePage() {
  return <NewResourceModal categories={await loadResourceCategories()} />
}
