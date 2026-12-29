'use client'

// The Champion's New / Edit event side sheet (redesign task 11), like the
// Super Admin one (sa-event-sheet.tsx). Opened from the calendar it slides in
// over it (an @modal route, so it has its own address and back / reload
// work); opened directly it shows as a card on the page. Built on
// ModalOverlay's 'sheet' variant: a dialog named by its title, focus kept
// inside, Escape or a click on the dimmed page closes it, and focus goes back
// to the opener. Headings and intro lines are today's.

import { useId, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import type { EventValues } from '@/app/(dashboard)/super-admin/events/edit-event-form'
import { ChampionEventSheetForm, type OwnClub } from './event-sheet-form'
import { NO_PERMISSION_TEXT } from '@/lib/champion/text'
import { EV_ICON, ICON_BTN, SECONDARY, Svg } from './events-parts'
import { BASE_PATH } from './events-view'

const SHELL = 'flex h-full flex-col border-l border-hmm-line bg-hmm-surface font-[family-name:var(--font-inter)] text-hmm-ink shadow-[-24px_0_60px_-30px_rgba(2,12,27,.5)]'

function Shell({ editing, onClose, children }: { editing: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <div className={SHELL}>
      <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-sm:px-4">
        <span aria-hidden="true" className="grid h-12 w-12 flex-none place-items-center rounded-[13px] bg-hmm-amber-tint text-hmm-amber-ink">
          <Svg className="h-[22px] w-[22px]">{EV_ICON.cal}</Svg>
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink">
            {editing ? 'Edit Event' : 'Schedule New Event'}
          </h2>
          <span className="text-[12.5px] text-hmm-muted">
            {editing ? 'Update this event’s details.' : 'Create a training cohort, awareness program, or wellness workshop.'}
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className={ICON_BTN}><Svg className="h-[19px] w-[19px]">{EV_ICON.x}</Svg></button>
      </div>
      {children}
    </div>
  )
}

function Sheet({ event, ownClub, onClose }: { event?: EventValues; ownClub: OwnClub; onClose: () => void }) {
  const formId = useId()
  return (
    <Shell editing={!!event} onClose={onClose}>
      <ChampionEventSheetForm event={event} ownClub={ownClub} onClose={onClose} formId={formId} />
    </Shell>
  )
}

// Instead of the form, when the Champion may not schedule events (HMM-551).
function NoPermission({ editing, onClose }: { editing: boolean; onClose: () => void }) {
  return (
    <Shell editing={editing} onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 max-sm:px-4">
        <p role="alert" className="m-0 rounded-xl border border-hmm-line bg-hmm-subtle px-4 py-3.5 text-[13.5px] leading-[1.55] text-hmm-ink">
          {editing ? NO_PERMISSION_TEXT.events.edit : NO_PERMISSION_TEXT.events.schedule}
        </p>
      </div>
      <div className="flex items-center justify-end gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4">
        <button type="button" onClick={onClose} className={SECONDARY}>Close</button>
      </div>
    </Shell>
  )
}

export function ChampionEventSheetModal({ event, ownClub }: { event?: EventValues; ownClub: OwnClub }) {
  const router = useRouter()
  const close = () => router.back()
  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={560}>
      <Sheet event={event} ownClub={ownClub} onClose={close} />
    </ModalOverlay>
  )
}

export function ChampionEventSheetStandalone({ event, ownClub }: { event?: EventValues; ownClub: OwnClub }) {
  const router = useRouter()
  return (
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(1000px,calc(100dvh-120px))] max-w-[560px] overflow-hidden rounded-2xl border border-hmm-line">
        <Sheet event={event} ownClub={ownClub} onClose={() => router.push(BASE_PATH)} />
      </div>
    </div>
  )
}

export function NoEventPermissionModal({ editing = false }: { editing?: boolean }) {
  const router = useRouter()
  const close = () => router.back()
  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={560}>
      <NoPermission editing={editing} onClose={close} />
    </ModalOverlay>
  )
}

export function NoEventPermissionStandalone({ editing = false }: { editing?: boolean }) {
  const router = useRouter()
  return (
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto max-w-[560px] overflow-hidden rounded-2xl border border-hmm-line">
        <NoPermission editing={editing} onClose={() => router.push(BASE_PATH)} />
      </div>
    </div>
  )
}
