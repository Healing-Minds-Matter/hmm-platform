import Link from 'next/link'
import { ScrollTable } from '@/components/scroll-table'
import { PageHeader } from '@/components/hmm/page-header'
import { ErrorState } from '@/components/hmm/list-states'
import { CATEGORIES_INTRO, CategoryCreateForm, CategoryHead, CategoryRow } from './category-controls'
import { loadCategoriesData } from './load-categories'
import { RI, RING, Svg } from '../resource-parts'
import { BASE } from '../resource-list'

export const metadata = { title: 'Resource Categories — HMM Super Admin' }

// Resources > Categories (sheet row 26), opened directly (a link or a
// reload). From the Resources page, "Manage categories" opens the same
// manager as a side sheet (@modal/(.)categories). Redesigned look, HMM-340.
export default async function ResourceCategoriesPage() {
  const { categories, counts, canManage, loadFailed } = await loadCategoriesData()

  return (
    <div data-hmm-page className="flex min-w-0 flex-col gap-5 p-6 max-sm:p-4 [&_button:focus-visible]:outline-solid">
      <Link href={BASE} className={`inline-flex w-fit items-center gap-1 rounded text-[12.5px] font-semibold text-hmm-link hover:underline ${RING}`}>
        <Svg className="h-3.5 w-3.5">{RI.back}</Svg>Learning Resources
      </Link>
      <PageHeader section="Outreach" title="Resource Categories" intro={CATEGORIES_INTRO} />

      {canManage && <section aria-label="Add a category" className="hmm-card p-[18px] max-sm:p-4"><CategoryCreateForm /></section>}

      <section aria-label="Categories" className="hmm-card min-w-0 hover:transform-none!">
        {loadFailed ? <ErrorState title="We couldn’t load the categories" /> : (
          <ScrollTable label="Categories" minWidth={640}>
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">Resource categories</caption>
              <CategoryHead />
              <tbody>
                {categories.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-[13px] text-hmm-muted">No categories yet.</td></tr>
                )}
                {categories.map(c => (
                  <CategoryRow key={c.id} category={c} resourceCount={counts[c.id] ?? 0} canManage={canManage} />
                ))}
              </tbody>
            </table>
          </ScrollTable>
        )}
      </section>
    </div>
  )
}
