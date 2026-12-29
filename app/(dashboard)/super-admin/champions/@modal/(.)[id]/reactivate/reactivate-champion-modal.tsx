'use client'

import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import { ReactivateChampionForm } from '../../../[id]/reactivate/reactivate-champion-form'

interface Champion { id: string; full_name: string; email: string; club_id: string | null }
interface Club { id: string; name: string; is_active?: boolean }

export function ReactivateChampionModal({
  champion,
  currentClub,
  activeClubs,
  alreadyActive = false,
}: {
  champion: Champion
  currentClub: Club | null
  activeClubs: Club[]
  alreadyActive?: boolean
}) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={500}>
      <ReactivateChampionForm champion={champion} currentClub={currentClub} activeClubs={activeClubs} alreadyActive={alreadyActive} onClose={close} />
    </ModalOverlay>
  )
}
