import { RouteModal } from '@/components/certifications/route-modal'
import { todayDateString } from '@/lib/org-date'
import { loadTypeForForm } from '../../../load-form-data'
import { RetireForm } from '../../../retire-form'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Retire certification type — HMM Super Admin' }

export default async function Modal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { type, impact } = await loadTypeForForm(id)
  return <RouteModal variant="sheet" maxWidth={560}><RetireForm type={type} impact={impact} today={todayDateString()} inModal /></RouteModal>
}
