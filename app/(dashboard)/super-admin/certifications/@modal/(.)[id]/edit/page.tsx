import { RouteModal } from '@/components/certifications/route-modal'
import { loadTypeForForm } from '../../../load-form-data'
import { TypeForm } from '../../../type-form'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'Edit certification type — HMM Super Admin' }

export default async function Modal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { type, issued } = await loadTypeForForm(id)
  return <RouteModal variant="sheet" maxWidth={560}><TypeForm type={type} issued={issued} inModal /></RouteModal>
}
