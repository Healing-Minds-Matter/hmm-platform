import { RouteModal } from '@/components/certifications/route-modal'
import { todayDateString } from '@/lib/org-date'
import { TypeForm } from '../../type-form'

// Tab title while this page or its sheet is open (HMM-508).
export const metadata = { title: 'New certification type — HMM Super Admin' }

export default function NewTypeModal() {
  return <RouteModal variant="sheet" maxWidth={560}><TypeForm today={todayDateString()} inModal /></RouteModal>
}
