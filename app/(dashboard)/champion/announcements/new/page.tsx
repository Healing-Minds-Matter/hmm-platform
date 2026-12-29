import { championAnnouncementContext } from '../champion-announcement-context'
import { ChampionAnnouncementSheetStandalone } from '../announcement-form-sheet'

export const metadata = { title: 'New Announcement — HMM Champion' }

// Sheet row 61, limited to the Champion's own club. Opened directly (a link or
// a reload): the New announcement sheet as a card on the page (redesign 13).
export default async function NewChampionAnnouncementPage() {
  const ctx = await championAnnouncementContext()
  if (!ctx) return null
  return <ChampionAnnouncementSheetStandalone ownClub={ctx.ownClub} canPublish={ctx.canPublish} />
}
