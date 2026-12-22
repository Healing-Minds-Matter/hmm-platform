import { championAnnouncementContext } from '../../champion-announcement-context'
import { ChampionAnnouncementSheetModal } from '../../announcement-form-sheet'

export default async function InterceptedNewChampionAnnouncementPage() {
  const ctx = await championAnnouncementContext()
  if (!ctx) return null
  return <ChampionAnnouncementSheetModal ownClub={ctx.ownClub} canPublish={ctx.canPublish} />
}
