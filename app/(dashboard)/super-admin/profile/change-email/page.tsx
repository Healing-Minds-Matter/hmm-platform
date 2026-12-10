import { loadProfileScreen } from '../load-profile'
import { ProfileScreen } from '../profile-screen'
import { ChangeEmailSheet } from '../change-email-sheet'

export const metadata = { title: 'Change Sign-in Email — HMM Super Admin' }

// Opened straight from its URL (a refresh or a bookmark): the Profile page
// with the Change sign-in email sheet open on top. Closing goes to Profile.
export default async function ChangeEmailFallbackPage() {
  const data = await loadProfileScreen()
  return (
    <>
      <ProfileScreen data={data} />
      <ChangeEmailSheet currentEmail={data.profile.email} pendingEmail={data.pendingEmail} standalone />
    </>
  )
}
