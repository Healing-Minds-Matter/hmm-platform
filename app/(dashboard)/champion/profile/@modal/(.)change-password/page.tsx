import { ChangePasswordSheet } from '../../change-password-sheet'

export const metadata = { title: 'Change Password — HMM Champion' }

// Change password opened from the profile page: a side sheet over it.
export default function InterceptedChampionChangePasswordPage() {
  return <ChangePasswordSheet />
}
