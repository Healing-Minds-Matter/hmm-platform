import { loadChampionProfile } from '../load-profile'
import { ProfileScreen } from '../profile-screen'
import { ChangePasswordSheet } from '../change-password-sheet'

export const metadata = { title: 'Change Password — HMM Champion' }

// Opened straight from its URL (a refresh or a bookmark): the profile page
// with the Change password sheet on top. Closing goes to the profile.
export default async function ChampionChangePasswordPage() {
  const data = await loadChampionProfile()
  return (
    <>
      <ProfileScreen data={data} />
      <ChangePasswordSheet standalone />
    </>
  )
}
