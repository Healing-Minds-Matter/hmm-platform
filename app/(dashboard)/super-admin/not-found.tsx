import { NotFoundPanel } from '@/components/not-found-panel'

// HMM-555: shown inside the Super Admin portal (menu and top bar stay).
export default function SuperAdminNotFound() {
  return <NotFoundPanel homeHref="/super-admin" homeLabel="Back to the dashboard" tabTitle="Page not found — HMM Super Admin" />
}
