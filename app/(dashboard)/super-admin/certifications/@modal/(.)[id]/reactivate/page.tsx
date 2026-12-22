import { redirect } from 'next/navigation'
import { RouteModal } from '@/components/certifications/route-modal'
import { todayDateString } from '@/lib/org-date'
import { loadTypeForForm } from '../../../load-form-data'
import { ReactivateForm } from '../../../reactivate-form'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Reactivate certification type — HMM Super Admin' }

export default async function Modal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { type, impact } = await loadTypeForForm(id)
  if (type.status !== 'retired') redirect(`/super-admin/certifications/${id}`)
  return <RouteModal maxWidth={480}><ReactivateForm type={type} stopped={impact.stopped} today={todayDateString()} inModal /></RouteModal>
}
