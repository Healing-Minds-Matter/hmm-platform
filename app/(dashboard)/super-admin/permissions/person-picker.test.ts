// @vitest-environment jsdom
import { createElement as h } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ModalOverlay } from '@/components/modal-overlay'

const actions = vi.hoisted(() => ({
  grantIndividualExceptionAction: vi.fn(async (...args: [unknown, FormData]) => (void args, null)),
  createDelegationAction: vi.fn(async (...args: [unknown, FormData]) => (void args, null)),
}))
vi.mock('@/actions/permissions', () => actions)

import { DelegationSheetForm } from './delegations/new/delegation-sheet-form'
import { NewExceptionForm } from './exceptions/new/new-exception-form'

const users = [
  { id: 'u1', full_name: 'ZZ Ana Perera', role: 'champion' },
  { id: 'u2', full_name: 'ZZ Ben Silva', role: 'gatekeeper' },
]
const permissions = [{ key: 'bulk', label: 'Bulk import', category: 'Community & Gatekeeper Management', restricted_to: null }]
const roleDefaults = [{ role: 'champion', permission: 'bulk', is_enabled: true }]

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
  HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

const key = (k: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key: k })
const button = (name: RegExp) => screen.getByRole('button', { name })
function choose(name: RegExp, text: string) {
  fireEvent.click(button(name))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: text } })
  key('Enter')
}

describe('person picker', () => {
  it('narrows the list, says when nobody matches, and Esc closes only the list', () => {
    const onClose = vi.fn()
    render(h(ModalOverlay, { onClose, children: [h('h2', { key: 'h' }, 'Add'), h(NewExceptionForm, { key: 'f', users, permissions, roleDefaults, onClose })] }))
    fireEvent.click(button(/^Person/))
    expect(screen.getAllByRole('option')).toHaveLength(2)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ben' } })
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([expect.stringContaining('ZZ Ben Silva')])
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'nobody' } })
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.getByText(/No active Champion or Gatekeeper matches/)).toBeTruthy()
    key('Escape')
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(document.activeElement).toBe(button(/^Person/))
    expect(onClose).not.toHaveBeenCalled()
    key('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows the role default for the chosen person, and Enter never submits', () => {
    render(h(NewExceptionForm, { users, permissions, roleDefaults, onClose: () => {} }))
    expect(screen.queryByText(/Role default:/)).toBeNull()
    choose(/^Person/, 'ana')
    expect(screen.getByText('Role default: Allow')).toBeTruthy()
    choose(/^Person/, 'ben')
    expect(screen.getByText('Role default: Deny')).toBeTruthy()
    expect(actions.grantIndividualExceptionAction).not.toHaveBeenCalled()
  })

  it('still requires a person, and moves focus to the picker', async () => {
    render(h(NewExceptionForm, { users, permissions, roleDefaults, onClose: () => {} }))
    fireEvent.click(button(/Grant exception/))
    expect(await screen.findByText('Person is required.')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(button(/^Person/)))
    expect(actions.grantIndividualExceptionAction).not.toHaveBeenCalled()
    choose(/^Person/, 'ana')
    expect(screen.queryByText('Person is required.')).toBeNull()
  })

  it('sends the same exception fields as before', async () => {
    render(h(NewExceptionForm, { users, permissions, roleDefaults, onClose: () => {} }))
    choose(/^Person/, 'ben')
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
  it('once the delegator is chosen, only the same role in the same club is offered, with a help line', () => {
    render(h(DelegationSheetForm, { users: delegationUsers, onClose: () => {} }))
    expect(screen.getByText(/must have the same role in the same club/)).toBeTruthy()
    choose(/^Delegator/, 'ana')
    expect(screen.getByText('Only active Champions in the same club as the delegator are listed.')).toBeTruthy()
    fireEvent.click(button(/^Delegate /))
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([expect.stringContaining('ZZ Ben Silva')])
  })

  it('a covering person who no longer qualifies is cleared when the delegator changes', () => {
    render(h(DelegationSheetForm, { users: delegationUsers, onClose: () => {} }))
    choose(/^Delegate /, 'cara')
    expect(button(/^Delegate /).textContent).toContain('ZZ Cara Other')
    choose(/^Delegator/, 'ana')
    expect(button(/^Delegate /).textContent).not.toContain('ZZ Cara Other')
  })

  it('says so when nobody qualifies', () => {
    render(h(DelegationSheetForm, { users: delegationUsers, onClose: () => {} }))
    choose(/^Delegator/, 'dan')
    expect(screen.getByText('Nobody else qualifies to cover this person right now.')).toBeTruthy()
  })
})

describe('delegation summary', () => {
  it('appears once both people are chosen, counts both end days, and sends the same fields', async () => {
    render(h(DelegationSheetForm, { users: delegationUsers, onClose: () => {} }))
    choose(/^Delegator/, 'ana')
    expect(screen.queryByText(/will also have/)).toBeNull()
    choose(/^Delegate /, 'ben')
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
