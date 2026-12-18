'use client'

import { useRouter } from 'next/navigation'
import { SideSheet } from '@/components/hmm/side-sheet'
import { NewGroupForm } from '../../../groups/new/new-group-form'
import { P } from '../../../perm-ui'

// Create group as a side sheet over the Groups tab (portal redesign, HMM-346).
export default function InterceptedNewGroupPage() {
  const router = useRouter()
  const close = () => router.back()
  // Client page, so no `metadata` export: React puts this <title> in the head (HMM-508).
  return (
    <>
    <title>Create Group — HMM Super Admin</title>
    <SideSheet title="Create group" sub="Give a set of people the same extra (or reduced) access." badge={P.users} onClose={close}>
      <NewGroupForm onClose={close} />
    </SideSheet>
    </>
  )
}
