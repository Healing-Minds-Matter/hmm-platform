'use client'

// New / Edit opened directly (a link or a reload, not from the list): the
// same panel, shown as a card on the page, like Create club (HMM-337).

import { useRouter } from 'next/navigation'
import type { ClubOption } from '@/app/(dashboard)/super-admin/events/event-clubs-field'
import type { AnnouncementValues } from './announcement-form'
import { AnnouncementSheetForm } from './announcement-sheet-form'
import { SHEET_SHELL } from './announcement-sheet'

export function StandaloneAnnouncementSheet({ announcement, clubs }: { announcement?: AnnouncementValues; clubs: ClubOption[] }) {
  const router = useRouter()
  return (
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(1000px,calc(100dvh-120px))] max-w-[600px] overflow-hidden rounded-2xl border border-hmm-line">
        <div className={SHEET_SHELL}>
          <AnnouncementSheetForm announcement={announcement} clubs={clubs} onClose={() => router.push('/super-admin/announcements')} />
        </div>
      </div>
    </div>
  )
}
