import { CheckPage, type CheckPageProps } from './check-page'

export const metadata = { title: 'Check a Person’s Access — HMM Super Admin' }

// Opened directly (a link in a new tab, or a refresh of the sheet).
export default function CheckAccessPage(props: CheckPageProps) {
  return <CheckPage {...props} />
}
