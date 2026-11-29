// Upcoming events on the Super Admin dashboard: the ranges a Super Admin can
// pick and how many events are listed. Kept out of actions/dashboard.ts
// because a 'use server' file may only export async functions.

export type EventsFilter = 'next_7_days' | 'next_30_days' | 'next_90_days' | 'next_365_days' | 'all_upcoming'

/** How many upcoming events the dashboard lists (the total is counted separately). */
export const EVENTS_SHOWN = 4

/** Days ahead for each range; all_upcoming has no end. */
export const EVENT_WINDOW_DAYS: Record<EventsFilter, number | null> = {
  next_7_days: 7,
  next_30_days: 30,
  next_90_days: 90,
  next_365_days: 365,
  all_upcoming: null,
}

/** Selected when the dashboard opens. All upcoming, as in the latest design
 *  (Story 2.1 originally said Next 30 days; changed at the user's request, 30 Nov 2026). */
export const DEFAULT_EVENTS_FILTER: EventsFilter = 'all_upcoming'

/** The range buttons, in the design's order (All first). */
export const EVENTS_FILTERS: { id: EventsFilter; button: string; heading: string }[] = [
  { id: 'all_upcoming', button: 'All', heading: 'All upcoming' },
  { id: 'next_7_days', button: '7 days', heading: 'Next 7 days' },
  { id: 'next_30_days', button: '30 days', heading: 'Next 30 days' },
  { id: 'next_90_days', button: 'Quarter', heading: 'Next 3 months' },
  { id: 'next_365_days', button: 'Year', heading: 'Next 12 months' },
]
