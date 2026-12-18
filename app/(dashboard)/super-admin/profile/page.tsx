import { loadProfileScreen } from './load-profile'
import { ProfileScreen } from './profile-screen'

export const metadata = { title: 'My Profile — HMM Super Admin' }

// Redesigned Profile page (HMM-349). Data and the Super Admin check are in
// loadProfileScreen (server side); the layout is in ProfileScreen.
export default async function ProfilePage() {
  const data = await loadProfileScreen()
  return <ProfileScreen data={data} />
}
