'use client'

// The Champion's New / Edit announcement side sheet (redesign task 13): the
// Super Admin sheet's look (super-admin/announcements/announcement-sheet-form.tsx)
// with what today's Champion forms offer and say (create-announcement-form.tsx /
// announcement-form.tsx with ownClub). The audience is the Champion's own
// club, read-only; they may narrow it to particular people in it. Same field
// names and server actions (createAnnouncementAction / updateAnnouncementAction),
// so every message stays the same; the server and the database check the
// same rules again. No phone preview.

import { useActionState, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createAnnouncementAction, updateAnnouncementAction, type AnnouncementActionState } from '@/actions/announcements'
import { useSubmitWithoutReset } from '@/hooks/use-submit-without-reset'
import { FormErrorsProvider, useFormErrors } from '@/hooks/use-form-errors'
import { FieldError } from '@/components/field-error'
import { formLevelError } from '@/lib/form-errors'
import { SheetBody, SheetSection } from '@/components/hmm/side-sheet'
import { CONTROL, HI, Icon, LABEL } from '@/components/hmm/ui'
import type { AnnouncementValues } from '@/app/(dashboard)/super-admin/announcements/announcement-form'
import { Choice, ERR, INPUT, PeopleField, RecipientLine, Required, Toggle, initialPeopleMode, type PeopleMode } from '@/app/(dashboard)/super-admin/announcements/sheet-fields'
import { AI, PRIMARY, RING, SECONDARY, Svg } from './announcement-parts'
import { AnnouncementSheet, SHEET_SHELL, SheetHead } from './announcement-sheet'
import { NO_PERMISSION_MESSAGE } from './permission-message'
import { ChampionScheduleField } from './schedule-field'

export type OwnClub = { id: string; name: string }
type Priority = 'standard' | 'mandatory' | 'urgent'

export const BASE = '/champion/announcements'
// Today's labels.
const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'standard', label: 'Standard Notice' },
  { value: 'mandatory', label: 'Mandatory / Sign-off' },
  { value: 'urgent', label: 'Urgent Broadcast' },
]
const PRIORITY_DOT: Record<Priority, string> = { standard: 'bg-hmm-muted', mandatory: 'bg-hmm-amber', urgent: 'bg-hmm-err' }
const PIN_HELP = 'Shows in the featured carousel at the top of the mobile app’s Announcements screen. Multiple announcements can be pinned at once.'
const CREATE_INTRO = 'Broadcast news, protocol updates, and event alerts across the platform'

// Today's formatting buttons on the new-announcement message: they add Markdown marks.
const FORMAT: { label: string; icon: React.ReactNode; before: string; after: string; placeholder: string }[] = [
  { label: 'bold', icon: <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" />, before: '**', after: '**', placeholder: 'bold text' },
  { label: 'italic', icon: <path d="M19 4h-9M14 20H5M15 4 9 20" />, before: '_', after: '_', placeholder: 'italic text' },
  { label: 'bullet', icon: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />, before: '- ', after: '', placeholder: 'list item' },
  { label: 'numbered', icon: <path d="M10 6h10M10 12h10M10 18h10M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />, before: '1. ', after: '', placeholder: 'list item' },
  { label: 'link', icon: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>, before: '[', after: '](https://)', placeholder: 'link text' },
]

export function ChampionAnnouncementForm({ announcement: a, ownClub, onClose }: {
  /** Edit: the announcement; omit to create one. */
  announcement?: AnnouncementValues
  ownClub: OwnClub
  onClose: () => void
}) {
  const [state, formAction, isPending] = useActionState<AnnouncementActionState, FormData>(a ? updateAnnouncementAction : createAnnouncementAction, null)
  const submit = useSubmitWithoutReset(formAction)
  const fe = useFormErrors(state)
  const { bindForm, onSubmit: checkThen } = fe

  const [priority, setPriority] = useState<Priority>(a?.priority ?? 'standard')
  const [isPinned, setIsPinned] = useState(a?.is_pinned ?? false)
  const [status, setStatus] = useState<'published' | 'draft'>(a?.status === 'draft' ? 'draft' : 'published')
  const [recipientIds, setRecipientIds] = useState<string[]>(a?.recipient_ids ?? [])
  const [peopleMode, setPeopleMode] = useState<PeopleMode>(initialPeopleMode(a))
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const clubIds = [ownClub.id]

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
    el.focus()
    const cursor = start + f.before.length + text.length
    el.setSelectionRange(cursor, cursor)
  }

  const formError = formLevelError(state)

  return (
    <form ref={bindForm} noValidate onSubmit={checkThen(submit)} className="flex min-h-0 flex-1 flex-col">
      <FormErrorsProvider value={fe}>
        {a && <input type="hidden" name="announcement_id" value={a.id} />}
        {/* As today: a Champion's audience is always their own club. */}
        <input type="hidden" name="audience" value="specific_clubs" />
        <input type="hidden" name="club_scope" value="selected" />
        <input type="hidden" name="club_ids" value={ownClub.id} />
        <input type="hidden" name="priority" value={priority} />
        <input type="hidden" name="is_pinned" value={isPinned ? 'true' : ''} />
        {a && <input type="hidden" name="intent" value={status === 'draft' ? 'draft' : 'publish'} />}

        <SheetBody>
          {formError && (
            <p role="alert" className="m-0 flex items-start gap-2.5 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{HI.info}</Icon><span>{formError}</span>
            </p>
          )}

          <SheetSection title="Announcement">
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor="title" className={LABEL}>Announcement Title<Required /></label>
              <input id="title" name="title" type="text" required autoComplete="off" defaultValue={a?.title ?? ''}
                placeholder={a ? undefined : 'e.g. Mandatory Recertification Window & Protocol Updates'} className={INPUT} />
              <FieldError name="title" className={ERR} />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor="body" className={LABEL}>Announcement Content<Required /></label>
              <div className="overflow-hidden rounded-xl border border-hmm-line-strong bg-hmm-surface focus-within:outline-2 focus-within:outline-solid focus-within:outline-hmm-focus">
                {!a && (
                  <div role="toolbar" aria-label="Message formatting" aria-controls="body" className="flex items-center gap-0.5 border-b border-hmm-line bg-hmm-subtle px-1.5 py-1">
                    {FORMAT.map(f => (
                      <button key={f.label} type="button" onClick={() => format(f)} aria-label={f.label} title={f.label}
                        className={`grid h-8 w-8 place-items-center rounded-lg text-hmm-ink-2 transition-colors hover:bg-hmm-surface hover:text-hmm-ink ${RING}`}>
                        <Svg className="h-[15px] w-[15px]">{f.icon}</Svg>
                      </button>
                    ))}
                    <span className="ml-auto pr-1.5 text-[11.5px] text-hmm-ink-2">Markdown / Rich Text</span>
                  </div>
                )}
                <textarea
                  ref={bodyRef}
                  id="body"
                  name="body"
                  rows={6}
                  required
                  defaultValue={a?.body ?? ''}
                  placeholder={a ? undefined : 'All certified peer advocates and clinical gatekeepers…'}
                  className={`${CONTROL} block resize-y rounded-none! border-0! px-3 py-2.5 leading-[1.55] focus:outline-none!`}
                />
              </div>
              <FieldError name="body" className={ERR} />
            </div>
          </SheetSection>

          <SheetSection title="Target Audience & Visibility">
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className={LABEL}>Clubs</span>
              <div className="flex min-h-[42px] items-center gap-2 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-2">
                <Svg className="h-4 w-4 flex-none text-hmm-muted">{AI.people}</Svg>
                <span className="min-w-0 break-words text-[13.5px] font-semibold text-hmm-ink">{ownClub.name}</span>
                <span className="ml-auto flex-none text-[11.5px] text-hmm-ink-2">Your club</span>
              </div>
              <FieldError name="club_ids" className={ERR} />
            </div>
            <PeopleField clubIds={clubIds} selected={recipientIds} onChange={setRecipientIds} mode={peopleMode} onModeChange={setPeopleMode} />
            <RecipientLine audience="specific_clubs" allClubs={false} clubIds={clubIds} recipientIds={peopleMode === 'chosen' ? recipientIds : []} nobodyPicked={peopleMode === 'chosen' && recipientIds.length === 0} />
          </SheetSection>

          <SheetSection title="Priority & Urgency Level">
            <Choice label="Priority & Urgency Level" hideLabel value={priority} options={PRIORITIES} onChange={setPriority} dot={v => PRIORITY_DOT[v]} />
            <FieldError name="priority" className={ERR} />
            {a && (
              <Choice label="Status" value={status} options={[{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' }]} onChange={setStatus} />
            )}
            <Toggle checked={isPinned} onChange={setIsPinned} label="Pin to top of Gatekeeper feed" help={PIN_HELP} />
          </SheetSection>

          <SheetSection title="Publication Schedule">
            <ChampionScheduleField publishIso={a?.publish_date} expiryIso={a?.expiry_date} />
          </SheetSection>
        </SheetBody>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4 max-sm:[&>button]:flex-1">
          <button type="button" onClick={onClose} className={SECONDARY}>Cancel</button>
          <span className="flex-1 max-sm:hidden" />
          {a ? (
            <button type="submit" disabled={isPending} className={PRIMARY}>{isPending ? 'Saving…' : 'Save Changes'}</button>
          ) : (
            <>
              <button type="submit" name="intent" value="draft" disabled={isPending} className={SECONDARY}>Save as Draft</button>
              <button type="submit" name="intent" value="publish" disabled={isPending} className={PRIMARY}>
                <Svg>{AI.send}</Svg>{isPending ? 'Publishing…' : 'Publish Announcement'}
              </button>
            </>
          )}
        </div>
      </FormErrorsProvider>
    </form>
  )
}

// Today's message when the Champion may not publish, in the sheet.
function NoPermission({ onClose }: { onClose: () => void }) {
  return (
    <>
      <SheetBody>
        <p role="alert" className="m-0 rounded-xl border border-hmm-line bg-hmm-subtle px-4 py-3.5 text-[13.5px] leading-[1.55] text-hmm-ink">{NO_PERMISSION_MESSAGE}</p>
      </SheetBody>
      <div className="flex items-center justify-end gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4">
        <button type="button" onClick={onClose} className={SECONDARY}>Close</button>
      </div>
    </>
  )
}

type SheetProps = { announcement?: AnnouncementValues; ownClub: OwnClub; canPublish: boolean }

function heading(a?: AnnouncementValues) {
  return a ? { title: 'Edit Announcement' } : { title: 'Create New Announcement', extra: <span className="block text-[12.5px] leading-[1.45] text-hmm-muted">{CREATE_INTRO}</span> }
}

function Content({ announcement, ownClub, canPublish, onClose }: SheetProps & { onClose: () => void }) {
  return canPublish
    ? <ChampionAnnouncementForm announcement={announcement} ownClub={ownClub} onClose={onClose} />
    : <NoPermission onClose={onClose} />
}

/** Opened from the list: slides in over it (an @modal route). */
export function ChampionAnnouncementSheetModal(props: SheetProps) {
  const router = useRouter()
  const close = () => router.back()
  return (
    <AnnouncementSheet {...heading(props.announcement)} onClose={close} width={600}>
      <Content {...props} onClose={close} />
    </AnnouncementSheet>
  )
}

/** Opened directly (a link or a reload): the same sheet, as a card on the page. */
export function ChampionAnnouncementSheetStandalone(props: SheetProps) {
  const router = useRouter()
  const close = () => router.push(BASE)
  return (
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(1000px,calc(100dvh-120px))] max-w-[600px] overflow-hidden rounded-2xl border border-hmm-line">
        <div className={SHEET_SHELL}>
          <SheetHead {...heading(props.announcement)} onClose={close} />
          <Content {...props} onClose={close} />
        </div>
      </div>
    </div>
  )
}
