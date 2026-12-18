import { NewClubModal } from './new-club-modal'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Create Club — HMM Super Admin' }

export default function InterceptedNewClubPage() {
  return <NewClubModal />
}
