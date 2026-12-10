import { CreateClubForm } from '../create-club-form'

export const metadata = { title: 'Create Club — HMM Super Admin' }

export default function NewClubPage() {
  return (
    // Opened directly (not from the Clubs list): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[500px] overflow-hidden rounded-2xl">
        <CreateClubForm />
      </div>
    </div>
  )
}
