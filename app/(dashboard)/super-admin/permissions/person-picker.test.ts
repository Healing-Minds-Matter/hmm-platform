// @vitest-environment jsdom
import { createElement as h } from 'react'
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModalOverlay } from '@/components/modal-overlay'

// HMM-632: the pickers search on the server as you type. These stand-ins
// search `people.list` the same way (name contains the text; delegates must
// share the delegator's role and club).
type Person = { id: string; full_name: string; role: string; club_id?: string | null }
const people = vi.hoisted(() => ({ list: [] as Person[], searches: [] as string[] }))
const actions = vi.hoisted(() => {
  const match = (q: string) => people.list.filter(p => p.full_name.toLowerCase().includes(q.trim().toLowerCase()))
  return {
    grantIndividualExceptionAction: vi.fn(async (...args: [unknown, FormData]) => (void args, null)),
    createDelegationAction: vi.fn(async (...args: [unknown, FormData]) => (void args, null)),
    searchPermissionPeopleAction: async (q: string) => { people.searches.push(q); return match(q) },
    searchDelegatesAction: async (delegatorId: string | null, q: string) => {
      const d = people.list.find(p => p.id === delegatorId)
      return match(q).filter(p => !d || (p.id !== d.id && p.role === d.role && p.club_id === d.club_id))
    },
  }
})
vi.mock('@/actions/permissions', () => actions)

import { DelegationSheetForm } from './delegations/new/delegation-sheet-form'
import { NewExceptionForm } from './exceptions/new/new-exception-form'

const users = [
  { id: 'u1', full_name: 'ZZ Ana Perera', role: 'champion' },
  { id: 'u2', full_name: 'ZZ Ben Silva', role: 'gatekeeper' },
]
const permissions = [{ key: 'bulk', label: 'Bulk import', category: 'Community & Gatekeeper Management', restricted_to: null }]
const roleDefaults = [{ role: 'champion', permission: 'bulk', is_enabled: true }]

// Searches wait briefly for typing to pause.
configure({ asyncUtilTimeout: 4000 })

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
  HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList
})
beforeEach(() => { people.list = users; people.searches = [] })
afterEach(() => { cleanup(); vi.clearAllMocks() })

const key = (k: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key: k })
const button = (name: RegExp) => screen.getByRole('button', { name })
/** Opens a picker, types, waits for the server's answer, and picks the first match. */
async function choose(name: RegExp, text: string) {
  fireEvent.click(button(name))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: text } })
  await screen.findByRole('option', { name: new RegExp(text, 'i') })
  key('Enter')
}

describe('person picker', () => {
  it('searches the server as you type, says when nobody matches, and Esc closes only the list', async () => {
    const onClose = vi.fn()
    render(h(ModalOverlay, { onClose, children: [h('h2', { key: 'h' }, 'Add'), h(NewExceptionForm, { key: 'f', hasPeople: true, permissions, roleDefaults, onClose })] }))
    fireEvent.click(button(/^Person/))
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ben' } })
    expect(screen.getByText('Searching…')).toBeTruthy()
    await waitFor(() => expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([expect.stringContaining('ZZ Ben Silva')]))
    expect(people.searches).toEqual(['', 'ben'])
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'nobody' } })
    expect(await screen.findByText(/No active Champion or Gatekeeper matches/)).toBeTruthy()
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    key('Escape')
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(document.activeElement).toBe(button(/^Person/))
    expect(onClose).not.toHaveBeenCalled()
    key('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows the role default for the chosen person, and Enter never submits', async () => {
    render(h(NewExceptionForm, { hasPeople: true, permissions, roleDefaults, onClose: () => {} }))
    expect(screen.queryByText(/Role default:/)).toBeNull()
    await choose(/^Person/, 'ana')
    expect(screen.getByText('Role default: Allow')).toBeTruthy()
    await choose(/^Person/, 'ben')
    expect(screen.getByText('Role default: Deny')).toBeTruthy()
    expect(actions.grantIndividualExceptionAction).not.toHaveBeenCalled()
  })

  it('still requires a person, and moves focus to the picker', async () => {
    render(h(NewExceptionForm, { hasPeople: true, permissions, roleDefaults, onClose: () => {} }))
    fireEvent.click(button(/Grant exception/))
    expect(await screen.findByText('Person is required.')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(button(/^Person/)))
    expect(actions.grantIndividualExceptionAction).not.toHaveBeenCalled()
    await choose(/^Person/, 'ana')
    expect(screen.queryByText('Person is required.')).toBeNull()
  })

  it('sends the same exception fields as before', async () => {
    render(h(NewExceptionForm, { hasPeople: true, permissions, roleDefaults, onClose: () => {} }))
    await choose(/^Person/, 'ben')
    fireEvent.click(screen.getByRole('checkbox'))
    await act(async () => { fireEvent.click(button(/Grant exception/)) })
    const fd = actions.grantIndividualExceptionAction.mock.calls[0][1]
    expect([fd.get('user_id'), fd.get('is_enabled'), fd.getAll('permissions')]).toEqual(['u2', 'true', ['bulk']])
  })
})

// HMM-624: a delegate must have the delegator's role and club.
const delegationUsers = [
  { id: 'u1', full_name: 'ZZ Ana Perera', role: 'champion', club_id: 'c1' },
  { id: 'u2', full_name: 'ZZ Ben Silva', role: 'champion', club_id: 'c1' },
  { id: 'u3', full_name: 'ZZ Cara Other', role: 'champion', club_id: 'c2' },
  { id: 'u4', full_name: 'ZZ Dan Keeper', role: 'gatekeeper', club_id: 'c1' },
]

describe('delegation covering person (HMM-624)', () => {
  beforeEach(() => { people.list = delegationUsers })

  it('once the delegator is chosen, only the same role in the same club is offered, with a help line', async () => {
    render(h(DelegationSheetForm, { hasPeople: true, onClose: () => {} }))
    expect(screen.getByText(/must have the same role in the same club/)).toBeTruthy()
    await choose(/^Delegator/, 'ana')
    expect(screen.getByText('Only active Champions in the same club as the delegator are listed.')).toBeTruthy()
    fireEvent.click(button(/^Delegate /))
    await waitFor(() => expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([expect.stringContaining('ZZ Ben Silva')]))
  })

  it('a covering person who no longer qualifies is cleared when the delegator changes', async () => {
    render(h(DelegationSheetForm, { hasPeople: true, onClose: () => {} }))
    await choose(/^Delegate /, 'cara')
    expect(button(/^Delegate /).textContent).toContain('ZZ Cara Other')
    await choose(/^Delegator/, 'ana')
    expect(button(/^Delegate /).textContent).not.toContain('ZZ Cara Other')
  })

  it('says so when nobody qualifies', async () => {
    render(h(DelegationSheetForm, { hasPeople: true, onClose: () => {} }))
    await choose(/^Delegator/, 'dan')
    expect(await screen.findByText('Nobody else qualifies to cover this person right now.')).toBeTruthy()
  })

  it('says so when there is nobody at all to pick', () => {
    render(h(DelegationSheetForm, { hasPeople: false, onClose: () => {} }))
    expect(screen.getByText('No active Champions or Gatekeepers exist yet.')).toBeTruthy()
  })
})

describe('delegation summary', () => {
  it('appears once both people are chosen, counts both end days, and sends the same fields', async () => {
    people.list = delegationUsers
    render(h(DelegationSheetForm, { hasPeople: true, onClose: () => {} }))
    await choose(/^Delegator/, 'ana')
    expect(screen.queryByText(/will also have/)).toBeNull()
    await choose(/^Delegate /, 'ben')
    expect(screen.getByText('ZZ Ben Silva will also have ZZ Ana Perera’s access (Champion).')).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/^Starts/), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText(/^Ends/), { target: { value: '2026-12-05' } })
    expect(screen.getByText(/For 5 days\./)).toBeTruthy()
    await act(async () => { fireEvent.click(button(/Create delegation/)) })
    expect(Object.fromEntries(actions.createDelegationAction.mock.calls[0][1].entries())).toEqual({
      delegator_id: 'u1', delegate_id: 'u2', starts_at: '2026-12-01', ends_at: '2026-12-05',
    })
  })
})
