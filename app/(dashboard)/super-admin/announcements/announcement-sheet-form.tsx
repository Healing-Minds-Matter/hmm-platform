'use client'

// New / Edit announcement panel for Super Admins (portal redesign, Dec 2026,
// HMM-337; design: the prototype's side sheet). Same fields, rules, messages
// and server actions as today's form (createAnnouncementAction /
// updateAnnouncementAction); only the look is new. The Champion portal keeps
// using create-announcement-form.tsx / announcement-form.tsx, unchanged.

import { useActionState, useEffect, useRef, useState } from 'react'
import { createAnnouncementAction, updateAnnouncementAction, type AnnouncementActionState } from '@/actions/announcements'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { SheetBody, SheetSection } from '@/components/hmm/side-sheet'
import { CONTROL, HI, Icon, LABEL } from '@/components/hmm/ui'
import type { ClubOption } from '@/app/(dashboard)/super-admin/events/event-clubs-field'
import type { AnnouncementValues } from './announcement-form'
import { AUDIENCE_NAME, PRIORITY_LABEL, announcementTab, type Audience, type Priority } from './announcement-list'
import { AI, PRIMARY, RING, SECONDARY, StatusTag, Svg } from './announcement-parts'
import { SheetHead } from './announcement-sheet'
import { PRIORITY_HELP, appSender, appTimeAgo, gatekeepersSeeIt } from './app-preview'
import { AppPreview } from './app-preview-card'
import { TitleCounter } from './title-counter'
import { Choice, ClubsField, ERR, INPUT, PeopleField, RecipientLine, Required, ScheduleField, Toggle, initialPeopleMode, type PeopleMode } from './sheet-fields'

const AUDIENCES: Audience[] = ['all', 'champions', 'gatekeepers', 'specific_clubs']
const PRIORITIES: Priority[] = ['standard', 'mandatory', 'urgent']
const AUDIENCE_HELP: Record<Audience, string> = {
  all: 'All Champions and Gatekeepers.',
  champions: 'Champions only.',
  gatekeepers: 'Gatekeepers only.',
  specific_clubs: 'Champions and Gatekeepers of the clubs you choose.',
}
const PRIORITY_DOT: Record<Priority, string> = { standard: 'bg-hmm-muted', mandatory: 'bg-hmm-amber', urgent: 'bg-hmm-err' }

// Formatting buttons over the message (as today): they add Markdown marks.
const FORMAT: { label: string; icon: React.ReactNode; before: string; after: string; placeholder: string }[] = [
  { label: 'Bold', icon: AI.bold, before: '**', after: '**', placeholder: 'bold text' },
  { label: 'Italic', icon: AI.italic, before: '_', after: '_', placeholder: 'italic text' },
  { label: 'Bullet list', icon: AI.ul, before: '- ', after: '', placeholder: 'list item' },
  { label: 'Numbered list', icon: AI.ol, before: '1. ', after: '', placeholder: 'list item' },
  { label: 'Link', icon: AI.link, before: '[', after: '](https://)', placeholder: 'link text' },
]

export function AnnouncementSheetForm({ announcement: a, clubs, onClose }: {
  /** Edit: the announcement; omit to create one. */
  announcement?: AnnouncementValues
  clubs: ClubOption[]
  onClose: () => void
}) {
  const [state, formAction, isPending] = useActionState<AnnouncementActionState, FormData>(a ? updateAnnouncementAction : createAnnouncementAction, null)
  const submit = useSubmitWithoutReset(formAction)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe

  const [audience, setAudience] = useState<Audience>(a?.audience ?? 'all')
  const [priority, setPriority] = useState<Priority>(a?.priority ?? 'standard')
  const [isPinned, setIsPinned] = useState(a?.is_pinned ?? false)
  const [clubChoice, setClubChoice] = useState({ allClubs: a?.is_all_clubs ?? false, clubIds: a?.club_ids ?? [] })
  const [recipientIds, setRecipientIds] = useState<string[]>(a?.recipient_ids ?? [])
  const [peopleMode, setPeopleMode] = useState<PeopleMode>(initialPeopleMode(a))
  const [intent, setIntent] = useState<'draft' | 'publish' | null>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  // Copies of what is typed, for the counter and the app preview only; the
  // fields themselves are unchanged and are what gets saved.
  const [title, setTitle] = useState(a?.title ?? '')
  const [body, setBody] = useState(a?.body ?? '')

  useEffect(() => {
    if (state?.success) onClose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  function format(f: typeof FORMAT[number]) {
    const el = bodyRef.current
    if (!el) return
    const { selectionStart: start, selectionEnd: end, value } = el
    const text = value.slice(start, end) || f.placeholder
    el.value = value.slice(0, start) + f.before + text + f.after + value.slice(end)
    setBody(el.value)
    el.focus()
    const cursor = start + f.before.length + text.length
    el.setSelectionRange(cursor, cursor)
  }

  const published = a?.status === 'published'
  const formError = formLevelError(state)

  return (
    <>
      <SheetHead
        eyebrow="Outreach · Announcements"
        title={a ? 'Edit announcement' : 'New announcement'}
        extra={a ? <StatusTag tab={announcementTab(a, new Date())} /> : undefined}
        onClose={onClose}
      />
      <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex min-h-0 flex-1 flex-col">
        <FormErrorsProvider value={fe}>
          {a && <input type="hidden" name="announcement_id" value={a.id} />}
          <input type="hidden" name="audience" value={audience} />
          <input type="hidden" name="priority" value={priority} />
          <input type="hidden" name="is_pinned" value={isPinned ? 'true' : ''} />

          <SheetBody>
            {formError && (
              <p role="alert" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
                <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{formError}</span>
              </p>
            )}

            <SheetSection title="Announcement">
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor="title" className={LABEL}>Title<Required /></label>
                <input id="title" name="title" type="text" required autoComplete="off" defaultValue={a?.title ?? ''} onInput={e => setTitle(e.currentTarget.value)} aria-describedby="title-count" placeholder="e.g. Updated crisis referral contacts" className={INPUT} />
                <TitleCounter id="title-count" title={title} />
                <FieldError name="title" className={ERR} />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor="body" className={LABEL}>Message<Required /></label>
                <div className="overflow-hidden rounded-xl border border-hmm-line-strong bg-hmm-surface focus-within:outline-2 focus-within:outline-solid focus-within:outline-hmm-focus">
                  <div role="toolbar" aria-label="Message formatting" aria-controls="body" className="flex items-center gap-0.5 border-b border-hmm-line bg-hmm-subtle px-1.5 py-1">
                    {FORMAT.map(f => (
                      <button key={f.label} type="button" onClick={() => format(f)} aria-label={f.label} title={f.label}
                        className={`grid h-8 w-8 place-items-center rounded-lg text-hmm-ink-2 transition-colors hover:bg-hmm-surface hover:text-hmm-ink ${RING}`}>
                        <Svg className="h-[15px] w-[15px]">{f.icon}</Svg>
                      </button>
                    ))}
                    <span className="ml-auto pr-1.5 text-[11.5px] text-hmm-ink-2">Markdown</span>
                  </div>
                  <textarea
                    ref={bodyRef}
                    id="body"
                    name="body"
                    rows={6}
                    required
                    defaultValue={a?.body ?? ''}
                    onInput={e => setBody(e.currentTarget.value)}
                    placeholder="e.g. The referral pathway has new contact details for urgent situations…"
                    className={`${CONTROL} block resize-y rounded-none! border-0! px-3 py-2.5 leading-[1.55] focus:outline-none!`}
                  />
                </div>
                <FieldError name="body" className={ERR} />
              </div>
            </SheetSection>

            <SheetSection title="Who sees it">
              <Choice
                label="Audience"
                required
                value={audience}
                options={AUDIENCES.map(v => ({ value: v, label: AUDIENCE_NAME[v] }))}
                onChange={setAudience}
                help={AUDIENCE_HELP[audience]}
              />
              {audience === 'specific_clubs' && (
                <>
                  <ClubsField clubs={clubs} defaultAllClubs={clubChoice.allClubs} defaultClubIds={clubChoice.clubIds} onChange={setClubChoice} />
                  {!clubChoice.allClubs && <PeopleField clubIds={clubChoice.clubIds} selected={recipientIds} onChange={setRecipientIds} mode={peopleMode} onModeChange={setPeopleMode} />}
                </>
              )}
              <RecipientLine audience={audience} allClubs={clubChoice.allClubs} clubIds={clubChoice.clubIds} recipientIds={peopleMode === 'chosen' ? recipientIds : []} nobodyPicked={audience === 'specific_clubs' && !clubChoice.allClubs && clubChoice.clubIds.length > 0 && peopleMode === 'chosen' && recipientIds.length === 0} />
            </SheetSection>

            <SheetSection title="Priority and pinning">
              <Choice
                label="Priority"
                value={priority}
                options={PRIORITIES.map(v => ({ value: v, label: PRIORITY_LABEL[v] }))}
                onChange={setPriority}
                dot={v => PRIORITY_DOT[v]}
                help={PRIORITY_HELP[priority]}
              />
              <FieldError name="priority" className={ERR} />
              <Toggle
                checked={isPinned}
                onChange={setIsPinned}
                label="Pin to top of Gatekeeper feed"
                help="Shows in the featured carousel at the top of the mobile app’s Announcements screen. Several can be pinned at once."
              />
            </SheetSection>

            <SheetSection title="When it shows">
              <ScheduleField publishIso={a?.publish_date} expiryIso={a?.expiry_date} published={published} />
            </SheetSection>

            <SheetSection title="Preview in the Gatekeeper app">
              <AppPreview
                visible={gatekeepersSeeIt(audience)}
                title={title.trim() || 'Your title appears here'}
                body={body.trim() || 'Your message appears here.'}
                priority={priority}
                pinned={isPinned}
                // Editing doesn't change who wrote it, so this goes by what is saved.
                sender={a ? appSender(a) : 'SUPER ADMIN'}
                timeAgo={a && published ? appTimeAgo(a.publish_date, new Date()) : 'Just now'}
              />
            </SheetSection>
          </SheetBody>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4 max-sm:[&>button]:flex-1">
            <button type="button" onClick={onClose} className={SECONDARY}>Cancel</button>
            <span className="flex-1 max-sm:hidden" />
            <button type="submit" name="intent" value="draft" disabled={isPending} onClick={() => setIntent('draft')} className={SECONDARY}>
              {isPending && intent === 'draft' ? 'Saving…' : published ? 'Save as draft' : 'Save draft'}
            </button>
            <button type="submit" name="intent" value="publish" disabled={isPending} onClick={() => setIntent('publish')} className={PRIMARY}>
              <Svg>{AI.send}</Svg>
              {isPending && intent === 'publish' ? (published ? 'Saving…' : 'Publishing…') : published ? 'Save changes' : 'Publish'}
            </button>
          </div>
        </FormErrorsProvider>
      </form>
    </>
  )
}
