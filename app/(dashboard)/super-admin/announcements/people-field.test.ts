// @vitest-environment jsdom
// HMM-632: "Only people I pick" searches on the server as you type, and looks
// the people already picked up by id, instead of loading everyone in the
// chosen clubs at once (which stopped at 1,000 people).
import { createElement as h, useState } from 'react'
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Person = { id: string; full_name: string; role: string; club_id: string }
const db = vi.hoisted(() => ({ people: [] as Person[], searches: [] as string[] }))
vi.mock('@/actions/announcements', () => ({
  searchCohortPeopleAction: async (_clubs: string[], q: string) => {
    db.searches.push(q)
    return db.people.filter(p => p.full_name.toLowerCase().includes(q.trim().toLowerCase()))
  },
  cohortPeopleByIdsAction: async (_clubs: string[], ids: string[]) => db.people.filter(p => ids.includes(p.id)),
  countAnnouncementRecipientsAction: async () => ({ count: 0 }),
}))

import { PeopleField } from './sheet-fields'

// Searches wait briefly for typing to pause.
configure({ asyncUtilTimeout: 4000 })

afterEach(cleanup)

function Harness({ selected: start }: { selected: string[] }) {
  const [selected, setSelected] = useState(start)
  return h('form', { 'data-testid': 'form' }, h(PeopleField, { clubIds: ['c1'], selected, onChange: setSelected, mode: 'chosen', onModeChange: () => {} }))
}
const picked = () => new FormData(screen.getByTestId('form') as HTMLFormElement).getAll('recipient_ids')

describe('PeopleField (HMM-632)', () => {
  it('keeps picked people who are still in the clubs, drops the rest, and searches as you type', async () => {
    db.people = [
      { id: 'p1', full_name: 'ZZ Ana Perera', role: 'gatekeeper', club_id: 'c1' },
      { id: 'p2', full_name: 'ZZ Ben Silva', role: 'champion', club_id: 'c1' },
      { id: 'p3', full_name: 'ZZ Cara Other', role: 'gatekeeper', club_id: 'c1' },
    ]
    db.searches = []
    render(h(Harness, { selected: ['p2', 'gone'] }))
    await waitFor(() => expect(picked()).toEqual(['p2']))
    expect((screen.getByRole('checkbox', { name: /ZZ Ben Silva/ }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('1 person picked.')).toBeTruthy()

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people' }), { target: { value: 'cara' } })
    await waitFor(() => expect(screen.getAllByRole('checkbox').map(c => c.parentElement?.textContent)).toEqual([expect.stringContaining('ZZ Cara Other')]))
    expect(db.searches).toContain('cara')
    fireEvent.click(screen.getByRole('checkbox', { name: /ZZ Cara Other/ }))
    // Still picked after the search changes and no longer lists them.
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people' }), { target: { value: '' } })
    await waitFor(() => expect(picked()).toEqual(['p2', 'p3']))
    expect(screen.getByText('2 people picked.')).toBeTruthy()
  })

  it('says so when nobody matches', async () => {
    db.people = [{ id: 'p1', full_name: 'ZZ Ana Perera', role: 'gatekeeper', club_id: 'c1' }]
    render(h(Harness, { selected: [] }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people' }), { target: { value: 'nobody' } })
    expect(await screen.findByText('No one matches “nobody”.')).toBeTruthy()
  })
})
