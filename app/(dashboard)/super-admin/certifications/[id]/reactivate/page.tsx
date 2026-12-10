import { redirect } from 'next/navigation'
import { todayDateString } from '@/lib/org-date'
import { loadTypeForForm } from '../../load-form-data'
import { ReactivateForm } from '../../reactivate-form'

export const metadata = { title: 'Reactivate certification type — HMM Super Admin' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { type, impact } = await loadTypeForForm(id)
  if (type.status !== 'retired') redirect(`/super-admin/certifications/${id}`)
  return (
    // Opened directly (not from the type's page): the same box, on its own.
    <div data-hmm-page className="p-6 max-sm:p-4">
      <div className="mx-auto max-w-[480px]">
        <ReactivateForm type={type} stopped={impact.stopped} today={todayDateString()} />
      </div>
    </div>
  )
}
