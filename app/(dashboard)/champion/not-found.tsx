import { NotFoundPanel } from '@/components/not-found-panel'

// HMM-555: shown inside the Champion portal (menu and top bar stay), for
// example when a Champion opens a Gatekeeper from another club.
export default function ChampionNotFound() {
  return <NotFoundPanel homeHref="/champion" homeLabel="Back to the dashboard" tabTitle="Page not found — HMM Champion" />
}
