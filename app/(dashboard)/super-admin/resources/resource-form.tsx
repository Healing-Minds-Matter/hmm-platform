'use client'

// Edit Resource, as a side sheet with sections (portal redesign, Dec 2026,
// HMM-340; design: the prototype's edit sheet). Same fields, names, labels
// and messages as before, and the same rules:
// - Which footer button is used decides the status (updateResourceAction):
//   draft: Save as Draft / Publish; published: Move to Draft / Save Changes.
// - The publication date message spells out what saving will do
//   (publication-message.ts), and moving a live resource to a future date
//   asks for confirmation first. Publishing a draft whose date has passed
//   moves it to today, on the server.

import { useActionState, useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useResourceSubmit } from '@/hooks/use-resource-submit'
import { updateResourceAction, type ResourceActionState } from '@/actions/resources'
import { categoryOptions, type ResourceCategory } from '@/lib/resource-categories'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { ModalOverlay } from '@/components/modal-overlay'
import { SHEET_FORM, SheetBody, SheetFooter, SheetSection } from '@/components/hmm/side-sheet'
import { formLevelError } from '@/lib/form-errors'
import { todayDateString } from '@/lib/org-date'
import { RESOURCE_FILE_RULES } from '@/lib/resource-file-types'
import { formatPublicationDate, needsRescheduleConfirmation, publicationMessage } from './publication-message'
import { BASE, isExternalUrl, resourceStatus } from './resource-list'
import { PRIMARY, RI, SECONDARY, StatusPill, Svg, typeIcon } from './resource-parts'
import { TypeChooser, UploadHelp } from './resource-form-parts'
import { ERR_DARK, FIELD_LABEL, HELP, INPUT, REQ, SheetHead, TEXTAREA } from './resource-sheet'

export interface ResourceValues {
  id: string
  title: string
  description: string | null
  type: string
  category: string | null
  category_id: string | null
  publication_date: string
  content_url: string | null
  content_text: string | null
  status: string
}

const MESSAGE_TONE = {
  info: 'border-hmm-line bg-hmm-navy-soft text-hmm-ink',
  warning: 'border-hmm-amber/50 bg-hmm-amber-tint text-hmm-ink',
  error: 'border-hmm-err/40 bg-hmm-err-soft text-hmm-ink',
} as const

export function EditResourceForm({ resource, categories, onClose, onSaved }: {
  resource: ResourceValues
  categories: ResourceCategory[]
  onClose?: () => void
  /** After a successful save; defaults to onClose. */
  onSaved?: () => void
}) {
  const router = useRouter()
  const close = onClose ?? (() => router.push(`${BASE}/${resource.id}`))
  const [state, formAction, isPending] = useActionState<ResourceActionState, FormData>(updateResourceAction, null)
  const { submit, uploading, uploadError } = useResourceSubmit(formAction)
  const errorMessage = uploadError ?? formLevelError(state)
  const [type, setType] = useState(resource.type)
  const isDraft = resource.status === 'draft'
  const today = todayDateString()
  const external = isExternalUrl(resource.content_url)

  // A draft's stored date is only a placeholder (the column can't be empty),
  // so its box starts empty: the real date is set when publishing.
  const [pubDate, setPubDate] = useState(isDraft ? '' : resource.publication_date)
  const pubMessage = publicationMessage(isDraft, resource.publication_date, pubDate, today)

  // Moving a live resource to a future date hides it from users right away,
  // so "Save Changes" asks for confirmation first in that one case.
  const [confirmOpen, setConfirmOpen] = useState(false)
  const confirmedRef = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe
  const publishButtonRef = useRef<HTMLButtonElement>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const isPublishIntent = submitter?.value === 'publish'
    if (
      isPublishIntent && !confirmedRef.current &&
      needsRescheduleConfirmation(isDraft, resource.publication_date, pubDate, today)
    ) {
      event.preventDefault()
      setConfirmOpen(true)
      return
    }
    confirmedRef.current = false
    submit(event)
  }

  function confirmReschedule() {
    setConfirmOpen(false)
    confirmedRef.current = true
    formRef.current?.requestSubmit(publishButtonRef.current ?? undefined)
  }

  useEffect(() => {
    if (state?.success) (onSaved ?? close)()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <>
      <SheetHead
        icon={typeIcon(type)}
        title="Edit Resource"
        sub="Update the content, category or publication date."
        extra={<StatusPill status={resourceStatus(resource, today)} />}
        onClose={close}
      />
      <form ref={el => { formRef.current = el; bindForm(el) }} noValidate onSubmit={e => checkThen(handleSubmit)(e)} className={SHEET_FORM}>
        <FormErrorsProvider value={fe}>
          <input type="hidden" name="resource_id" value={resource.id} />
          <SheetBody>
            {errorMessage && (
              <p role="alert" className="m-0 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">{errorMessage}</p>
            )}

            <SheetSection title="Resource type">
              <TypeChooser value={type} onChange={setType} />
              <FieldError name="type" className={ERR_DARK} />
            </SheetSection>

            <SheetSection title="Details">
              <div>
                <label htmlFor="title" className={FIELD_LABEL}>Title{REQ}</label>
                <input id="title" name="title" type="text" required defaultValue={resource.title} className={INPUT} />
                <FieldError name="title" className={ERR_DARK} />
              </div>
              <div>
                <label htmlFor="category_id" className={FIELD_LABEL}>Category{REQ}</label>
                <select id="category_id" name="category_id" required defaultValue={resource.category_id ?? ''} className={`${INPUT} pr-8`}>
                  <option value="" disabled>Select a category</option>
                  {/* Active categories, plus this resource's own one if it has since
                      been deactivated; the server allows that only while unchanged. */}
                  {categoryOptions(categories, resource.category_id).map(c => (
                    <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : ' (deactivated)'}</option>
                  ))}
                </select>
                <FieldError name="category_id" className={ERR_DARK} />
              </div>
              <div>
                <label htmlFor="publication_date" className={FIELD_LABEL}>Publication Date{!isDraft && REQ}</label>
                <input
                  id="publication_date"
                  name="publication_date"
                  type="date"
                  required={!isDraft}
                  value={pubDate}
                  onChange={e => {
                    setPubDate(e.target.value)
                    // Same wording as the message below, instead of the browser's own.
                    const message = publicationMessage(isDraft, resource.publication_date, e.target.value, today)
                    e.currentTarget.setCustomValidity(message?.tone === 'error' ? message.text : '')
                  }}
                  className={`${INPUT} [color-scheme:light] [.hmm-dark_&]:[color-scheme:dark]`}
                />
                <FieldError name="publication_date" className={ERR_DARK} />
                {/* Spells out what saving will do to the resource's visibility (publication-message.ts). */}
                {pubMessage && (
                  <p
                    role={pubMessage.tone === 'info' ? undefined : 'alert'}
                    className={`m-0 mt-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-[12.5px] leading-[18px] ${MESSAGE_TONE[pubMessage.tone]}`}
                  >
                    <Svg className={`mt-px h-4 w-4 flex-none ${pubMessage.tone === 'error' ? 'text-hmm-err' : pubMessage.tone === 'warning' ? 'text-hmm-amber-ink' : 'text-hmm-navy'}`}>
                      {pubMessage.tone === 'info' ? RI.info : RI.warn}
                    </Svg>
                    <span>{pubMessage.text}</span>
                  </p>
                )}
                {isDraft && !pubDate && <p className={HELP}>Or choose a future date to schedule it.</p>}
              </div>
            </SheetSection>

            <SheetSection title="Content">
              {type === 'article' ? (
                <>
                  <div>
                    <label htmlFor="content_text" className={FIELD_LABEL}>Article Content</label>
                    <textarea id="content_text" name="content_text" rows={6} defaultValue={resource.content_text ?? ''} className={TEXTAREA} />
                    <FieldError name="content_text" className={ERR_DARK} />
                  </div>
                  <div>
                    <label htmlFor="content_url" className={FIELD_LABEL}>External Link</label>
                    <input id="content_url" name="content_url" type="url" placeholder="https://…" defaultValue={external ? resource.content_url! : ''} className={INPUT} />
                    <FieldError name="content_url" className={ERR_DARK} />
                    <p className={HELP}>Provide article content, an external link, or both.</p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="file" className={FIELD_LABEL}>Upload File</label>
                    <input
                      id="file"
                      name="file"
                      type="file"
                      accept={(type === 'video' ? RESOURCE_FILE_RULES.video : RESOURCE_FILE_RULES.document).accept}
                      className={`${CONTROL_FILE}`}
                    />
                    <FieldError name="file" className={ERR_DARK} />
                    <UploadHelp type={type} />
                    {resource.content_url && !external && (
                      <p className={HELP}>A file is already attached. Uploading a new one replaces it.</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="content_url" className={FIELD_LABEL}>External URL</label>
                    <input id="content_url" name="content_url" type="url" placeholder="https://…" defaultValue={external ? resource.content_url! : ''} className={INPUT} />
                    <FieldError name="content_url" className={ERR_DARK} />
                    <p className={HELP}>Upload a file or link to an external URL (e.g. YouTube).</p>
                  </div>
                </>
              )}
              <div>
                <label htmlFor="description" className={FIELD_LABEL}>Description</label>
                <textarea id="description" name="description" rows={3} defaultValue={resource.description ?? ''} className={TEXTAREA} />
                <FieldError name="description" className={ERR_DARK} />
              </div>
            </SheetSection>
          </SheetBody>

          <SheetFooter>
            <button type="button" onClick={close} className={`${SECONDARY} mr-auto max-sm:mr-0`}>Cancel</button>
            <button type="submit" name="intent" value="draft" disabled={uploading || isPending} className={SECONDARY}>
              {isDraft ? 'Save as Draft' : 'Move to Draft'}
            </button>
            <button ref={publishButtonRef} type="submit" name="intent" value="publish" disabled={uploading || isPending} className={PRIMARY}>
              <Svg>{RI.upload}</Svg>
              {uploading ? 'Uploading file…' : isPending ? 'Saving…' : isDraft ? 'Publish' : 'Save Changes'}
            </button>
          </SheetFooter>
        </FormErrorsProvider>
      </form>

      {confirmOpen && (
        // Focus stays inside, Esc or a click outside = Cancel, and focus
        // returns to Save Changes. Sits above the sheet (z-[60]).
        <ModalOverlay
          onClose={() => setConfirmOpen(false)}
          maxWidth={440}
          backdropClassName="z-[60] bg-black/40"
          returnFocusRef={publishButtonRef}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reschedule-confirm-title"
            aria-describedby="reschedule-confirm-text"
            className="hmm-pop flex flex-col gap-4 rounded-[20px] border border-hmm-line bg-hmm-surface p-6 font-[family-name:var(--font-inter)] text-hmm-ink shadow-hmm-lg max-sm:p-5 [&_button:focus-visible]:outline-solid"
          >
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-hmm-amber-tint text-hmm-amber-ink"><Svg className="h-5 w-5">{RI.warn}</Svg></span>
              <h2 id="reschedule-confirm-title" className="m-0 min-w-0 flex-1 self-center break-words font-[family-name:var(--font-inter)]! text-[17px] font-bold! tracking-[-0.01em]!">
                Hide this resource until {formatPublicationDate(pubDate)}?
              </h2>
            </div>
            <p id="reschedule-confirm-text" className="m-0 text-[13.5px] text-hmm-ink-2">
              It&apos;s currently visible to Champions and Gatekeepers. If you continue, they won&apos;t see it
              until {formatPublicationDate(pubDate)}.
            </p>
            <div className="flex flex-wrap justify-end gap-2.5 max-sm:[&>button]:flex-1">
              <button type="button" autoFocus onClick={() => setConfirmOpen(false)} className={SECONDARY}>Cancel</button>
              <button type="button" onClick={confirmReschedule} className={PRIMARY}>Yes, reschedule</button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </>
  )
}

// The native file picker, in the field look (its button takes the hmm colours).
const CONTROL_FILE = 'block w-full rounded-xl border border-hmm-line-strong bg-hmm-surface px-2 py-2 text-[13px] text-hmm-ink-2 file:mr-3 file:rounded-lg file:border-0 file:bg-hmm-subtle file:px-3 file:py-1.5 file:text-[13px] file:font-semibold file:text-hmm-ink focus:outline-2 focus:outline-solid focus:outline-hmm-focus aria-invalid:border-hmm-err'
