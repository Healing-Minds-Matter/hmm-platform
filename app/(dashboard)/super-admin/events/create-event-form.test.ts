import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/actions/events', () => ({ createEventAction: vi.fn() }))

import { CreateEventForm } from './create-event-form'

// HMM-490: the form used the UTC date, which is still yesterday in Sri Lanka
// between midnight and 05:30.
describe('Schedule New Event: default Event Date', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  function defaultEventDate() {
    const html = renderToStaticMarkup(
      createElement(CreateEventForm, { clubs: [], ownClub: { id: 'club-1', name: 'ZZ Test Club' } }),
    )
    const input = html.match(/<input[^>]*name="event_date"[^>]*>/)?.[0]
    return input?.match(/value="([^"]*)"/)?.[1]
  }

  it.each([
    ['23:59 in Sri Lanka, just before midnight', '2026-12-14T18:29:59Z', '2026-12-14'],
    ['00:00 in Sri Lanka', '2026-12-14T18:30:00Z', '2026-12-15'],
    ['05:00 in Sri Lanka (23:30 UTC the day before)', '2026-12-14T23:30:00Z', '2026-12-15'],
    ['midday in Sri Lanka', '2026-12-15T06:30:00Z', '2026-12-15'],
    ['05:00 on New Year’s Day in Sri Lanka', '2026-12-31T23:30:00Z', '2027-01-01'],
  ])('is the Sri Lanka date at %s', (_when, now, expected) => {
    vi.setSystemTime(new Date(now))
    expect(defaultEventDate()).toBe(expected)
  })

  it('never takes the date from toISOString(), which is UTC', () => {
    const source = readFileSync(fileURLToPath(new URL('./create-event-form.tsx', import.meta.url)), 'utf8')
    expect(source).not.toContain('toISOString(')
    expect(source).toContain('defaultValue={todayDateString()}')
  })
})
