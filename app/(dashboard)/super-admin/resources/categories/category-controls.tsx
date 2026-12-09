'use client'

// Resource categories: add, rename, deactivate/reactivate and delete (unused
// only), sheet row 26. Restyled for the portal redesign (Dec 2026, HMM-340);
// the same server actions, rules and messages as before (the name limit and
// duplicate check live in lib/resource-categories.ts and the database).
// Used by the standalone Categories page and the Manage categories sheet.

import { useActionState, useState } from 'react'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { CATEGORY_NAME_MAX, type ResourceCategory } from '@/lib/resource-categories'
import {
  createCategoryAction, deleteCategoryAction, renameCategoryAction, setCategoryActiveAction,
} from '@/actions/resource-categories'
import { BTN } from '@/components/hmm/ui'
import { PRIMARY } from '../resource-parts'
import { ERR_DARK, INPUT } from '../resource-sheet'

const SMALL = `${BTN} h-9! px-3! text-[12.5px]! focus-visible:outline-solid`
const SMALL_SECONDARY = `${SMALL} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle`
const SMALL_DANGER = `${SMALL} border border-hmm-err/40 bg-hmm-surface text-hmm-err hover:border-hmm-err`
const ALERT = 'm-0 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3 py-2 text-[12.5px] text-hmm-ink'
const CELL = 'border-b border-hmm-line px-[18px] py-3 max-sm:px-4'

export const CATEGORIES_INTRO =
  'The categories offered when adding a resource. A category that is used by resources can’t be deleted — deactivate it instead: it stays on those resources but is no longer offered for new ones.'

export function CategoryCreateForm() {
  const [state, formAction, isPending] = useActionState(createCategoryAction, null)
  const submit = useSubmitWithoutReset(formAction)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  // Clear the box after a successful add (a fresh form for each success).
  const [key, setKey] = useState(0)
  const [seen, setSeen] = useState(state)
  if (state !== seen) {
    setSeen(state)
    if (state?.success) setKey(k => k + 1)
  }

  return (
    <form key={key} ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex flex-col gap-2">
      <FormErrorsProvider value={fe}>
        {formLevelError(state) && <p role="alert" className={ALERT}>{formLevelError(state)}</p>}
        <label htmlFor="new-category-name" className="text-[13px] font-semibold text-hmm-ink">New category name</label>
        <div className="flex items-start gap-2 max-sm:flex-col max-sm:items-stretch">
          <div className="min-w-0 flex-1">
            <input id="new-category-name" name="name" required maxLength={CATEGORY_NAME_MAX} autoComplete="off" placeholder="e.g. Youth Mental Health" className={INPUT} />
            <FieldError name="name" className={ERR_DARK} />
          </div>
          <button type="submit" disabled={isPending} className={PRIMARY}>
            {isPending ? 'Adding…' : 'Add category'}
          </button>
        </div>
      </FormErrorsProvider>
    </form>
  )
}

/** The table's header row, shared by the page and the sheet. */
export function CategoryHead() {
  const th = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted max-sm:px-4'
  return (
    <thead>
      <tr>
        <th scope="col" className={th}>Name</th>
        <th scope="col" className={th}>Status</th>
        <th scope="col" className={th}>Resources</th>
        <th scope="col" className={th}><span className="sr-only">Actions</span></th>
      </tr>
    </thead>
  )
}

export function CategoryRow({ category, resourceCount, canManage }: { category: ResourceCategory; resourceCount: number; canManage: boolean }) {
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [renameState, renameAction, renaming] = useActionState(renameCategoryAction, null)
  const [activeState, activeAction, toggling] = useActionState(setCategoryActiveAction, null)
  const [deleteState, deleteAction, deleting] = useActionState(deleteCategoryAction, null)
  const submitRename = useSubmitWithoutReset(renameAction)
  const fe = useFormErrors(renameState)
  const { bindForm, onSubmit: checkThen } = fe
  const rowError = formLevelError(activeState) ?? formLevelError(deleteState)

  const [seenRename, setSeenRename] = useState(renameState)
  if (renameState !== seenRename) {
    setSeenRename(renameState)
    if (renameState?.success) setEditing(false)
  }

  return (
    <tr className="align-top [&:last-child>*]:border-b-0">
      <th scope="row" className={`${CELL} text-left text-[13.5px] font-semibold text-hmm-ink`}>
        {editing ? (
          <form ref={bindForm} noValidate onSubmit={checkThen(submitRename)} className="flex min-w-[200px] flex-col gap-2">
            <FormErrorsProvider value={fe}>
              <input type="hidden" name="category_id" value={category.id} />
              <div>
                <label htmlFor={`rename-${category.id}`} className="sr-only">Category name</label>
                <input id={`rename-${category.id}`} name="name" required maxLength={CATEGORY_NAME_MAX} defaultValue={category.name} autoFocus className={INPUT} />
                <FieldError name="name" className={ERR_DARK} />
                {formLevelError(renameState) && <p role="alert" className={`${ALERT} mt-1.5`}>{formLevelError(renameState)}</p>}
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={renaming} className={`${SMALL} bg-hmm-amber text-hmm-on-amber hover:bg-hmm-amber-hover`}>{renaming ? 'Saving…' : 'Save'}</button>
                <button type="button" onClick={() => setEditing(false)} className={SMALL_SECONDARY}>Cancel</button>
              </div>
            </FormErrorsProvider>
          </form>
        ) : <span className="break-words">{category.name}</span>}
        {rowError && <p role="alert" className={`${ALERT} mt-1.5 font-normal`}>{rowError}</p>}
      </th>
      <td className={CELL}>
        <span className={`inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold ${
          category.is_active ? 'bg-hmm-ok-soft text-[#166534] [.hmm-dark_&]:text-hmm-ok' : 'bg-hmm-subtle text-hmm-ink-2'
        }`}>
          <i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{category.is_active ? 'Active' : 'Deactivated'}
        </span>
      </td>
      <td className={`${CELL} text-[13.5px] tabular-nums text-hmm-ink-2`}>{resourceCount}</td>
      <td className={CELL}>
        {canManage && !editing && (
          <div className="flex justify-end gap-1.5 whitespace-nowrap">
            <button type="button" onClick={() => setEditing(true)} className={SMALL_SECONDARY} aria-label={`Rename ${category.name}`}>
              Rename
            </button>
            <form action={activeAction}>
              <input type="hidden" name="category_id" value={category.id} />
              <input type="hidden" name="active" value={category.is_active ? 'false' : 'true'} />
              <button type="submit" disabled={toggling} className={SMALL_SECONDARY} aria-label={`${category.is_active ? 'Deactivate' : 'Reactivate'} ${category.name}`}>
                {category.is_active ? 'Deactivate' : 'Reactivate'}
              </button>
            </form>
            {/* Only an unused category can be deleted. */}
            {resourceCount === 0 && (confirmDelete ? (
              <form action={deleteAction} className="flex items-center gap-1.5">
                <input type="hidden" name="category_id" value={category.id} />
                <span className="text-[12.5px] text-hmm-ink-2">Delete?</span>
                <button type="submit" disabled={deleting} className={SMALL_DANGER}>Yes, delete</button>
                <button type="button" onClick={() => setConfirmDelete(false)} className={SMALL_SECONDARY}>No</button>
              </form>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className={SMALL_DANGER} aria-label={`Delete ${category.name}`}>
                Delete
              </button>
            ))}
          </div>
        )}
      </td>
    </tr>
  )
}
