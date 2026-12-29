import { SUPER_ADMIN_MANUAL } from '@/lib/help/manual-super-admin'
import { supportEmail } from '@/lib/help/support'
import { SaHelp } from './sa-help'

export const metadata = { title: 'Help — HMM Super Admin' }

// Sheet row 55: the Super Admin user manual, in the new look (HMM-489). The
// Champion help page still uses components/help/help-centre.tsx.
export default function SuperAdminHelpPage() {
  return <SaHelp manual={SUPER_ADMIN_MANUAL} supportEmail={supportEmail()} />
}
