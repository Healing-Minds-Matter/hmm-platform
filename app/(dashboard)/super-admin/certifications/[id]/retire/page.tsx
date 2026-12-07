import { todayDateString } from '@/lib/org-date'
import { loadTypeForForm } from '../../load-form-data'
import { RetireForm } from '../../retire-form'

export const metadata = { title: 'Retire certification type — HMM Super Admin' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { type, impact } = await loadTypeForForm(id)
  return (
    // Opened directly (not from the type's page): the same panel, as a card.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto h-[min(900px,calc(100dvh-120px))] max-w-[560px] overflow-hidden rounded-2xl">
        <RetireForm type={type} impact={impact} today={todayDateString()} />
      </div>
    </div>
  )
}
