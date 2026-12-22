'use client'

import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import { AnnouncementSheetForm } from '../../announcement-sheet-form'
import { SHEET_SHELL } from '../../announcement-sheet'
import type { ClubOption } from '@/app/(dashboard)/super-admin/events/event-clubs-field'

// New announcement, opened from the list: the redesigned side sheet (HMM-337).
export function NewAnnouncementModal({ clubs }: { clubs: ClubOption[] }) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={600}>
      <div className={SHEET_SHELL}>
        <AnnouncementSheetForm clubs={clubs} onClose={close} />
      </div>
    </ModalOverlay>
  )
}
