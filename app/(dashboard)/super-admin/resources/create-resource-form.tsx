'use client'

// Create New Resource, as a side sheet with sections (portal redesign, Dec
// 2026, HMM-340; design: the prototype's create sheet). Same fields, names,
// labels and messages as before, and the same save path: a chosen file is
// uploaded straight to private storage (useResourceSubmit), then
// createResourceAction saves the resource. Draft vs. published is decided
// only by the footer button used.

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useResourceSubmit } from '@/hooks/use-resource-submit'
import { createResourceAction } from '@/actions/resources'
import { categoryOptions, type ResourceCategory } from '@/lib/resource-categories'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { SHEET_FORM, SheetBody, SheetFooter, SheetSection } from '@/components/hmm/side-sheet'
import { formLevelError } from '@/lib/form-errors'
import { BASE } from './resource-list'
import { PRIMARY, RI, SECONDARY, Svg } from './resource-parts'
import { AudienceOptions, FileDropZone, TypeChooser } from './resource-form-parts'
import { ERR_DARK, FIELD_LABEL, HELP, INPUT, REQ, SheetHead, TEXTAREA } from './resource-sheet'

export function CreateResourceForm({ categories, onClose, onSaved }: {
  categories: ResourceCategory[]
  onClose?: () => void
  /** After a successful save; defaults to onClose. */
  onSaved?: () => void
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(BASE))
  const [state, formAction, isPending] = useActionState(createResourceAction, null)
  const { submit, uploading, uploadError } = useResourceSubmit(formAction)
  const busy = uploading || isPending
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const errorMessage = uploadError ?? formLevelError(state)
  const [type, setType] = useState('video')

  useEffect(() => {
    if (state?.success) (onSaved ?? close)()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <>
      <SheetHead
        icon={RI.book}
        title="Create New Resource"
        sub="Upload and publish learning materials, clinical guidelines, or video trainings."
        onClose={close}
      />
      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className={SHEET_FORM}>
        <FormErrorsProvider value={fe}>
          <SheetBody>
            {errorMessage && (
              <p role="alert" className="m-0 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">{errorMessage}</p>
            )}

            <SheetSection title="Resource type">
              <TypeChooser value={type} onChange={setType} />
            </SheetSection>

            <SheetSection title="Details">
              <div>
                <label htmlFor="title" className={FIELD_LABEL}>Resource Title{REQ}</label>
                <input id="title" name="title" type="text" required autoComplete="off" placeholder="e.g. Gatekeeper Core Intervention Protocol" className={INPUT} />
                <FieldError name="title" className={ERR_DARK} />
              </div>
              <div className="grid grid-cols-2 gap-3.5 max-sm:grid-cols-1">
                <div>
                  <label htmlFor="category_id" className={FIELD_LABEL}>Category{REQ}</label>
                  <select id="category_id" name="category_id" required defaultValue="" className={`${INPUT} pr-8`}>
                    <option value="" disabled>Select a category</option>
                    {/* Active categories, managed under Manage categories (sheet row 26). */}
                    {categoryOptions(categories).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <FieldError name="category_id" className={ERR_DARK} />
                </div>
                <div>
                  <label htmlFor="estimated_completion" className={FIELD_LABEL}>Estimated Completion <span className="font-normal text-hmm-muted">(optional)</span></label>
                  <input id="estimated_completion" name="estimated_completion" type="text" autoComplete="off" placeholder="e.g. 15 min video" className={INPUT} />
                  <FieldError name="estimated_completion" className={ERR_DARK} />
                </div>
              </div>
            </SheetSection>

            <SheetSection title="Content">
              {type === 'article' ? (
                <>
                  <div>
                    <label htmlFor="content_text" className={FIELD_LABEL}>Article Content</label>
                    <textarea id="content_text" name="content_text" rows={6} placeholder="e.g. Write or paste the article here…" className={TEXTAREA} />
                    <FieldError name="content_text" className={ERR_DARK} />
                  </div>
                  <div>
                    <label htmlFor="content_url_article" className={FIELD_LABEL}>External Link</label>
                    <input id="content_url_article" name="content_url" type="url" placeholder="https://…" className={INPUT} />
                    <FieldError name="content_url" className={ERR_DARK} />
                    <p className={HELP}>Provide article content, an external link, or both.</p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="content_url" className={FIELD_LABEL}>Video Link or Media Upload{REQ}</label>
                    <input id="content_url" name="content_url" type="url" placeholder={type === 'video' ? 'https://vimeo.com/…' : 'https://…'} className={INPUT} />
                    <FieldError name="content_url" className={ERR_DARK} />
                    <p className={HELP}>Upload a file or link to an external URL.</p>
                  </div>
                  <FileDropZone type={type} />
                </>
              )}
              <div>
                <label htmlFor="description" className={FIELD_LABEL}>Description Summary{REQ}</label>
                <textarea id="description" name="description" required rows={3} placeholder="e.g. A short summary shown under the title in the app." className={TEXTAREA} />
                <FieldError name="description" className={ERR_DARK} />
              </div>
            </SheetSection>

            <SheetSection title="Target audience & visibility">
              <AudienceOptions />
            </SheetSection>
          </SheetBody>

          <SheetFooter>
            <button type="button" onClick={close} className={`${SECONDARY} mr-auto max-sm:mr-0`}>Cancel</button>
            <button type="submit" name="intent" value="draft" disabled={busy} className={SECONDARY}>Save as Draft</button>
            <button type="submit" name="intent" value="publish" disabled={busy} className={PRIMARY}>
              <Svg>{RI.upload}</Svg>
              {uploading ? 'Uploading file…' : isPending ? 'Saving…' : 'Publish Resource'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>
    </>
  )
}
