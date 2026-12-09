import { SaEventSheetModal } from '../../sa-event-sheet'
import { loadNewEventClubs } from '../../sa-event-sheet-data'

// New event, opened from the calendar: the redesigned side sheet (HMM-334).
// Its own address (/super-admin/events/new) keeps back / reload working.
export default async function InterceptedNewEventPage() {
  return <SaEventSheetModal clubs={await loadNewEventClubs()} />
}
