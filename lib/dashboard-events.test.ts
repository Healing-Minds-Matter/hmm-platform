import { describe, expect, it } from 'vitest'
import { DEFAULT_EVENTS_FILTER, EVENTS_FILTERS, EVENT_WINDOW_DAYS } from '@/lib/dashboard-events'

describe('dashboard Upcoming events ranges', () => {
  it('lists All first, as in the latest design', () => {
    expect(EVENTS_FILTERS.map(f => f.button)).toEqual(['All', '7 days', '30 days', 'Quarter', 'Year'])
  })

  it('opens on All upcoming, with no end date', () => {
    expect(DEFAULT_EVENTS_FILTER).toBe('all_upcoming')
    expect(EVENT_WINDOW_DAYS[DEFAULT_EVENTS_FILTER]).toBeNull()
  })
})
