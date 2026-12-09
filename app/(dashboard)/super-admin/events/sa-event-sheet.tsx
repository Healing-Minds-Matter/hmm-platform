'use client'

// The New / Edit event side sheet (portal redesign, Dec 2026, HMM-334).
// Opened from the calendar it slides in over it (an @modal route, so it has
// its own address and back / reload work); opened directly it shows as a
// card on the page, like New / Edit announcement. Built on ModalOverlay's
// 'sheet' variant: a dialog named by its title, focus kept inside, Escape or
// a click on the dimmed page closes it, and focus goes back to the opener.

import { useId } from 'react'
import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import type { EventValues } from './edit-event-form'
import { SaEventSheetForm, type SheetClub } from './sa-event-sheet-form'
import { EV_ICON, ICON_BTN, Svg } from './sa-events-parts'

const SHELL = 'flex h-full flex-col border-l border-hmm-line bg-hmm-surface font-[family-name:var(--font-inter)] text-hmm-ink shadow-[-24px_0_60px_-30px_rgba(2,12,27,.5)]'

function Sheet({ event, clubs, onClose }: { event?: EventValues; clubs: SheetClub[]; onClose: () => void }) {
  const formId = useId()
  return (
    <div className={SHELL}>
      <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-sm:px-4">
        <span aria-hidden="true" className="grid h-12 w-12 flex-none place-items-center rounded-[13px] bg-hmm-amber-tint text-hmm-amber-ink">
          <Svg className="h-[22px] w-[22px]">{EV_ICON.cal}</Svg>
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink">
            {event ? 'Edit event' : 'Schedule New Event'}
          </h2>
          <span className="text-[12.5px] text-hmm-muted">
            {event ? 'Update this event’s details.' : 'Create a training cohort, awareness program, or wellness workshop.'}
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className={ICON_BTN}><Svg className="h-[19px] w-[19px]">{EV_ICON.x}</Svg></button>
      </div>
      <SaEventSheetForm event={event} clubs={clubs} onClose={onClose} formId={formId} />
    </div>
  )
}

export function SaEventSheetModal({ event, clubs }: { event?: EventValues; clubs: SheetClub[] }) {
  const router = useRouter()
  const close = () => router.back()
  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={560}>
      <Sheet event={event} clubs={clubs} onClose={close} />
    </ModalOverlay>
  )
}

export function SaEventSheetStandalone({ event, clubs }: { event?: EventValues; clubs: SheetClub[] }) {
  const router = useRouter()
  return (
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(1000px,calc(100dvh-120px))] max-w-[560px] overflow-hidden rounded-2xl border border-hmm-line">
        <Sheet event={event} clubs={clubs} onClose={() => router.push('/super-admin/events')} />
      </div>
    </div>
  )
}
