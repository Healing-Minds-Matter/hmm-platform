'use client'

import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import { AnnouncementSheetForm } from '../../../announcement-sheet-form'
import { SHEET_SHELL } from '../../../announcement-sheet'
import type { AnnouncementValues } from '../../../announcement-form'
import type { ClubOption } from '@/app/(dashboard)/super-admin/events/event-clubs-field'

// Edit announcement, opened from the list or the view panel: the redesigned side sheet (HMM-337).
export function EditAnnouncementModal({ announcement, clubs }: { announcement: AnnouncementValues; clubs: ClubOption[] }) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={600}>
      <div className={SHEET_SHELL}>
        <AnnouncementSheetForm announcement={announcement} clubs={clubs} onClose={close} />
      </div>
    </ModalOverlay>
  )
}
