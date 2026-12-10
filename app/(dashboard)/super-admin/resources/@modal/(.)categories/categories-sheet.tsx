'use client'

import { useRouter } from 'next/navigation'
import { SheetBody, SheetSection } from '@/components/hmm/side-sheet'
import { ErrorState } from '@/components/hmm/list-states'
import { ScrollTable } from '@/components/scroll-table'
import { PINNED_THEME } from '@/components/hmm/club-page-parts'
import { CATEGORIES_INTRO, CategoryCreateForm, CategoryHead, CategoryRow } from '../../categories/category-controls'
import type { CategoriesData } from '../../categories/load-categories'
import { ResourceSheetModal, SheetHead } from '../../resource-sheet'
import { RI } from '../../resource-parts'

// The categories manager as a side sheet (HMM-340): the same rows and
// actions as the Categories page. The actions refresh the data underneath.
export function CategoriesSheet({ data }: { data: CategoriesData }) {
  const router = useRouter()
  const close = () => router.back()
  const { categories, counts, canManage, loadFailed } = data
  const off = categories.filter(c => !c.is_active).length

  return (
    <ResourceSheetModal onClose={close}>
      <SheetHead
        icon={RI.tag}
        title="Resource categories"
        sub={`${categories.length} ${categories.length === 1 ? 'category' : 'categories'}${off ? ` · ${off} deactivated` : ''}`}
        onClose={close}
      />
      <SheetBody>
        <p className="m-0 text-[13px] text-hmm-ink-2">{CATEGORIES_INTRO}</p>
        {canManage && <SheetSection title="Add a category"><CategoryCreateForm /></SheetSection>}
        {loadFailed ? <ErrorState title="We couldn’t load the categories" onRetry={() => router.refresh()} /> : (
          <ScrollTable label="Categories" minWidth={480} className={`shrink-0 overflow-x-auto rounded-2xl border border-hmm-line [&_td]:px-3 [&_th]:px-3 [&_thead_th:last-child]:w-[210px] ${PINNED_THEME}`}>
            <table className="w-full min-w-[480px] border-collapse text-left">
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
      </SheetBody>
    </ResourceSheetModal>
  )
}
