import { loadCategoriesData } from '../../categories/load-categories'
import { CategoriesSheet } from './categories-sheet'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Resource Categories — HMM Super Admin' }

// "Manage categories" opened from the Resources list: the manager as a side
// sheet (HMM-340). /super-admin/resources/categories still works as a page.
export default async function InterceptedCategoriesPage() {
  return <CategoriesSheet data={await loadCategoriesData()} />
}
