import { loadResourceCategories } from '@/lib/resource-categories.server'
import { StandaloneCreate } from '../standalone-forms'

export const metadata = { title: 'Create Resource — HMM Super Admin' }

export default async function NewResourcePage() {
  return <StandaloneCreate categories={await loadResourceCategories()} />
}
