import { loadCategoriesData } from '../../categories/load-categories'
import { CategoriesSheet } from './categories-sheet'

// "Manage categories" opened from the Resources list: the manager as a side
// sheet (HMM-340). /super-admin/resources/categories still works as a page.
export default async function InterceptedCategoriesPage() {
  return <CategoriesSheet data={await loadCategoriesData()} />
}
