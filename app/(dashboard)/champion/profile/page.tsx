import { loadChampionProfile } from './load-profile'
import { ProfileScreen } from './profile-screen'

export const metadata = { title: 'My Profile — HMM Champion' }

// Champion My profile (Champion redesign 15). Data and the Champion check are
// in loadChampionProfile (server side); the layout is in ProfileScreen.
export default async function ChampionProfilePage() {
  const data = await loadChampionProfile()
  return <ProfileScreen data={data} />
}
