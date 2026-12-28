import { CheckPage, type CheckPageProps } from '../check-page'

export const metadata = { title: 'Check a Person’s Access — HMM Super Admin' }

// The full page once a person is chosen on it (?user=); see check-page.tsx.
export default function CheckPersonPage(props: CheckPageProps) {
  return <CheckPage {...props} />
}
