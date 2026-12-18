import { notFound } from 'next/navigation'
import { loadAnnouncementForEdit } from '../../load-announcement-for-edit'
import { StandaloneAnnouncementSheet } from '../../standalone-sheet'

export const metadata = { title: 'Edit Announcement — HMM Super Admin' }

export default async function EditAnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const loaded = await loadAnnouncementForEdit(id)
  if (!loaded) notFound()

  return <StandaloneAnnouncementSheet announcement={loaded.announcement} clubs={loaded.clubs} />
}
