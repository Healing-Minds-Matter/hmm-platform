// @vitest-environment jsdom
import { createElement as h } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// HMM-465 also-check (HMM-150): after deactivating the only active Champion of
// a club from the Champion page, the "sole active champion" warning shows.
// No real account is touched: the server action is mocked.
const action = vi.hoisted(() => ({ result: { success: true, soleChampion: true } as { success?: boolean; soleChampion?: boolean; error?: string } }))
vi.mock('@/actions/champions', () => ({ deactivateChampionAction: vi.fn(async () => action.result) }))
// The shared button styles live next to the club actions; nothing here calls them.
vi.mock('@/actions/clubs', () => ({ deactivateClubAction: vi.fn(), reactivateClubAction: vi.fn() }))

import { ChampionStatusControls } from './champion-status-controls'
import { SOLE_CHAMPION_WARNING } from '../champion-deactivate-confirm'

afterEach(() => cleanup())

const ID = '55555555-5555-4555-8555-555555555555'
// Same shape as the page header: the Edit link is only there while active, so
// the controls keep their place when the page refreshes after deactivating.
const Header = ({ active }: { active: boolean }) =>
  h('div', null,
    h('a', { href: '#perm' }, 'View permissions'),
    active && h('a', { href: '#edit' }, 'Edit champion'),
    h(ChampionStatusControls, { champion: { id: ID, full_name: 'ZZ Test Champion', is_active: active } }))

async function deactivate() {
  const view = render(h(Header, { active: true }))
  fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, deactivate' })) })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  // revalidatePath refreshes the page: the Champion now shows as inactive.
  view.rerender(h(Header, { active: false }))
  return view
}

describe('Champion page: sole active champion warning', () => {
  it('shows the warning after deactivating the club\'s only active Champion', async () => {
    action.result = { success: true, soleChampion: true }
    await deactivate()
    expect(screen.getByRole('status').textContent).toContain(SOLE_CHAMPION_WARNING)
    expect(screen.getByRole('link', { name: /Reactivate/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows no warning when the club still has another active Champion', async () => {
    action.result = { success: true, soleChampion: false }
    await deactivate()
    expect(screen.queryByText(SOLE_CHAMPION_WARNING)).toBeNull()
  })

  it('keeps the question open with the error when deactivating fails', async () => {
    action.result = { error: 'The Champion could not be deactivated. Please try again.' }
    render(h(Header, { active: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, deactivate' })) })
    expect((await screen.findByRole('alert')).textContent).toContain('could not be deactivated')
    expect(screen.queryByText(SOLE_CHAMPION_WARNING)).toBeNull()
  })
})
