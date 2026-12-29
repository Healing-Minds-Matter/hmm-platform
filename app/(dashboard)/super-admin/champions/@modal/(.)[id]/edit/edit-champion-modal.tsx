'use client'

import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'
import { ChampionEditForm } from '../../../[id]/edit/champion-edit-form'

interface Champion {
  id: string
  full_name: string
  email: string
  phone: string | null
  title: string | null
  club_id: string | null
  version: number
}
interface Club { id: string; name: string }

export function EditChampionModal({ champion, clubs, pendingEmail }: { champion: Champion; clubs: Club[]; pendingEmail?: { email: string; expires: string } | null }) {
  const router = useRouter()
  const close = () => router.back()

  return (
    <ModalOverlay onClose={close} variant="sheet" maxWidth={500}>
      <ChampionEditForm champion={champion} clubs={clubs} pendingEmail={pendingEmail} onClose={close} />
    </ModalOverlay>
  )
}
