import { notFound } from 'next/navigation'
import { championAnnouncementContext, loadOwnAnnouncement } from '../../../champion-announcement-context'
import { ChampionAnnouncementSheetModal } from '../../../announcement-form-sheet'

export const metadata = { title: 'Edit Announcement — HMM Champion' }

export default async function InterceptedEditChampionAnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await championAnnouncementContext()
  if (!ctx) notFound()
  const loaded = await loadOwnAnnouncement(id, ctx.userId)
  if (!loaded) notFound()
  return <ChampionAnnouncementSheetModal announcement={loaded.announcement} ownClub={ctx.ownClub} canPublish={ctx.canPublish} />
}
