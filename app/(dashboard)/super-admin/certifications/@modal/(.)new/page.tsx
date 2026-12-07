import { RouteModal } from '@/components/certifications/route-modal'
import { todayDateString } from '@/lib/org-date'
import { TypeForm } from '../../type-form'

export default function NewTypeModal() {
  return <RouteModal variant="sheet" maxWidth={560}><TypeForm today={todayDateString()} inModal /></RouteModal>
}
