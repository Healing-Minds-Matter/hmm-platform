import { SaEventSheetStandalone } from '../sa-event-sheet'
import { loadNewEventClubs } from '../sa-event-sheet-data'

export const metadata = { title: 'Schedule Event — HMM Super Admin' }

// Opened directly (a link or a reload): the same sheet, as a card on the page.
export default async function NewEventPage() {
  return <SaEventSheetStandalone clubs={await loadNewEventClubs()} />
}
