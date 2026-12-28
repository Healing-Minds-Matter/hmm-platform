import { todayDateString } from '@/lib/org-date'
import { TypeForm } from '../type-form'

export const metadata = { title: 'New certification type — HMM Super Admin' }

export default function NewTypePage() {
  return (
    // Opened directly (not from the Certifications page): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[560px] overflow-hidden rounded-2xl">
        <TypeForm today={todayDateString()} />
      </div>
    </div>
  )
}
