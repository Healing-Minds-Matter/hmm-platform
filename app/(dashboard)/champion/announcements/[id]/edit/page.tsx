import { notFound } from 'next/navigation'
import { championAnnouncementContext, loadOwnAnnouncement } from '../../champion-announcement-context'
import { ChampionAnnouncementSheetStandalone } from '../../announcement-form-sheet'

export const metadata = { title: 'Edit Announcement — HMM Champion' }

// Sheet row 61, for the Champion's own announcements. Opened directly (a link
// or a reload): the Edit announcement sheet as a card on the page (redesign 13).
export default async function EditChampionAnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await championAnnouncementContext()
  if (!ctx) notFound()
  const loaded = await loadOwnAnnouncement(id, ctx.userId)
  if (!loaded) notFound()
  return <ChampionAnnouncementSheetStandalone announcement={loaded.announcement} ownClub={ctx.ownClub} canPublish={ctx.canPublish} />
}
