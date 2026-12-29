// @vitest-environment jsdom
// HMM-496: every change on the Permissions page shows its "saved" message
// after a confirmed save, and never after a failed one.
import { Component, createElement as h, useState, type ReactNode } from 'react'
import { act, cleanup, configure, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const actions = vi.hoisted(() => {
  const action = () => vi.fn<(...args: unknown[]) => Promise<unknown>>()
  return {
    grantIndividualExceptionAction: action(), createDelegationAction: action(), createGroupAction: action(),
    revokeIndividualExceptionAction: action(), endDelegationAction: action(), archiveGroupAction: action(),
    addGroupMemberAction: action(), removeGroupMemberAction: action(), setGroupPermissionAction: action(),
    updateRoleDefaultAction: action(),
  }
})
// HMM-632: the pickers search on the server. Plain functions, so resetAllMocks keeps them.
const searches = vi.hoisted(() => {
  const people = [{ id: 'u1', full_name: 'ZZ Ana Perera', role: 'champion', club_id: 'c1' }, { id: 'u2', full_name: 'ZZ Ben Silva', role: 'gatekeeper', club_id: 'c1' }]
  const match = (q: string) => people.filter(p => p.full_name.toLowerCase().includes(q.trim().toLowerCase()))
  return {
    searchPermissionPeopleAction: async (q: string) => match(q),
    searchDelegatesAction: async (_delegatorId: string | null, q: string) => match(q).map(u => ({ ...u, role: 'champion' })),
    searchGroupCandidatesAction: async (_groupId: string, q: string) => match(q),
  }
})
vi.mock('@/actions/permissions', () => ({ ...actions, ...searches }))

import { SavedMessageProvider } from '@/components/hmm/saved-message'
import { SideSheet } from '@/components/hmm/side-sheet'
import { DelegationEndButton } from './delegations/delegation-end-button'
import { DelegationSheetForm } from './delegations/new/delegation-sheet-form'
import { ExceptionRevokeButton } from './exceptions/exception-revoke-button'
import { NewExceptionForm } from './exceptions/new/new-exception-form'
import { GroupArchiveButton } from './groups/[id]/group-archive-button'
import { GroupMemberAddForm } from './groups/[id]/group-member-add-form'
import { GroupMemberRemoveButton } from './groups/[id]/group-member-remove-button'
import { GroupPermissionControl } from './groups/[id]/group-permission-control'
import { NewGroupForm } from './groups/new/new-group-form'
import { redirectPath } from './permissions-view'
import { RoleDefaultToggle } from './role-default-toggle'

const ERROR = 'Couldn’t save the change. Please try again.'
const SIGN_IN = '/login?next=%2Fsuper-admin%2Fpermissions'
const redirectTo = (path: string) => Object.assign(new Error('NEXT_REDIRECT'), { digest: `NEXT_REDIRECT;push;${path};307;` })
const permissions = [{ key: 'bulk', label: 'Bulk import', category: 'Community', restricted_to: null }]

// The pickers wait briefly for typing to pause before searching.
configure({ asyncUtilTimeout: 4000 })

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
  HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList
})
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.restoreAllMocks() })

// Stands in for Next's own boundary, which follows a redirect thrown by an action.
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? null : this.props.children }
}
const mount = (child: ReactNode) => render(h(SavedMessageProvider, { children: h(Boundary, null, child) }))
/** The shared message only: forms have status boxes of their own. */
const message = () => document.querySelector('body > [role="status"]')?.textContent
const alertText = () => screen.queryAllByRole('alert').map(e => e.textContent).join(' ')
const click = async (name: RegExp, role = 'button') => { await act(async () => { fireEvent.click(screen.getByRole(role, { name })) }) }

type Case = { name: string; action: keyof typeof actions; ui: () => ReactNode; run: () => Promise<void>; text: string; ok?: unknown }
const CASES: Case[] = [
  {
    name: 'revoke an exception', action: 'revokeIndividualExceptionAction', text: 'Exception revoked',
    ui: () => h(ExceptionRevokeButton, { overrideId: 'o1', userId: 'u1', permission: 'bulk', name: 'ZZ Ana', label: 'Bulk import', role: 'champion' }),
    run: async () => { await click(/^Revoke/); await click(/Yes, revoke/) },
  },
  {
    name: 'end a delegation', action: 'endDelegationAction', text: 'Delegation ended early',
    ui: () => h(DelegationEndButton, { delegationId: 'd1', delegator: 'ZZ Ana', delegate: 'ZZ Ben' }),
    run: async () => { await click(/^End early/); await click(/Yes, end it/) },
  },
  {
    name: 'remove a member', action: 'removeGroupMemberAction', text: 'Member removed',
    ui: () => h(GroupMemberRemoveButton, { groupId: 'g1', groupName: 'ZZ Group', userId: 'u1', name: 'ZZ Ana' }),
    run: async () => { await click(/^Remove/); await click(/Yes, remove/) },
  },
  {
    name: 'add a member', action: 'addGroupMemberAction', text: 'Member added',
    ui: () => h(GroupMemberAddForm, { groupId: 'g1', anyoneToAdd: true }),
    run: async () => { await pick(/^Add a member/, 'ana'); await click(/^Add$/) },
  },
  {
    name: 'change a group permission', action: 'setGroupPermissionAction', text: 'Group permission changed',
    ui: () => h(GroupPermissionControl, { groupId: 'g1', permission: 'bulk', label: 'Bulk import', initialSetting: 'unset' }),
    run: () => click(/^Deny$/, 'radio'),
  },
  {
    name: 'role default on', action: 'updateRoleDefaultAction', text: 'Allowed for all Champions by default', ok: null,
    ui: () => h(RoleDefaultToggle, { role: 'champion', permission: 'bulk', label: 'Bulk import', initialEnabled: false }),
    run: () => click(/Bulk import/, 'switch'),
  },
  {
    name: 'role default off', action: 'updateRoleDefaultAction', text: 'Turned off for all Gatekeepers by default', ok: null,
    ui: () => h(RoleDefaultToggle, { role: 'gatekeeper', permission: 'bulk', label: 'Bulk import', initialEnabled: true }),
    run: () => click(/Bulk import/, 'switch'),
  },
]

describe.each(CASES)('$name', ({ action, ui, run, text, ok = { success: true } }) => {
  it('saved → the message, no error', async () => {
    actions[action].mockResolvedValue(ok)
    mount(ui())
    expect(message()).toBe('')
    await run()
    expect(actions[action]).toHaveBeenCalledTimes(1)
    expect(message()).toBe(text)
    expect(alertText()).toBe('')
  })
  it('not saved → the error, no message', async () => {
    actions[action].mockResolvedValue({ error: ERROR })
    mount(ui())
    await run()
    expect(message()).toBe('')
    expect(alertText()).toContain(ERROR)
  })
  it('server can’t be reached → an error, no message', async () => {
    actions[action].mockRejectedValue(new Error('offline'))
    mount(ui())
    await run()
    expect(message()).toBe('')
    expect(alertText()).toContain('Couldn’t reach the server')
  })
})

describe('signed out while saving', () => {
  // updateRoleDefaultAction's handling is older (lib/role-default-save.ts) and unchanged.
  it.each(CASES.filter(c => c.action !== 'updateRoleDefaultAction'))('$name → no message', async ({ action, ui, run }) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    actions[action].mockRejectedValue(redirectTo(SIGN_IN))
    mount(ui())
    await run()
    expect(message()).toBe('')
  })
})

describe('group Allow / Deny switch', () => {
  const chosen = () => screen.getAllByRole('radio').find(r => r.getAttribute('aria-checked') === 'true')?.textContent
  it('goes back to its old setting when the save fails, and can be tried again', async () => {
    actions.setGroupPermissionAction.mockResolvedValueOnce({ error: ERROR }).mockResolvedValueOnce({ success: true })
    mount(h(GroupPermissionControl, { groupId: 'g1', permission: 'bulk', label: 'Bulk import', initialSetting: 'allow' }))
    await click(/^Deny$/, 'radio')
    expect(chosen()).toBe('Allow')
    expect(screen.getByRole('radiogroup').getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
    await click(/^Deny$/, 'radio')
    expect(chosen()).toBe('Deny')
    expect(alertText()).toBe('')
    const fd = actions.setGroupPermissionAction.mock.calls[0][0] as FormData
    expect(Object.fromEntries(fd.entries())).toEqual({ group_id: 'g1', permission: 'bulk', setting: 'deny' })
  })
})

describe('add a member', () => {
  it('keeps the person chosen after a failure, clears after a save, and sends the same fields', async () => {
    actions.addGroupMemberAction.mockResolvedValueOnce({ error: ERROR }).mockResolvedValueOnce({ success: true })
    mount(h(GroupMemberAddForm, { groupId: 'g1', anyoneToAdd: true }))
    const chosenName = () => screen.getByRole('button', { name: /^Add a member/ }).textContent
    await pick(/^Add a member/, 'ben')
    await click(/^Add$/)
    expect(chosenName()).toContain('ZZ Ben Silva')
    await click(/^Add$/)
    expect(chosenName()).not.toContain('ZZ Ben Silva')
    const fd = actions.addGroupMemberAction.mock.calls[0][0] as FormData
    expect(Object.fromEntries(fd.entries())).toEqual({ group_id: 'g1', user_id: 'u2' })
  })
  it('says so when everyone is already a member', () => {
    mount(h(GroupMemberAddForm, { groupId: 'g1', anyoneToAdd: false }))
    expect(screen.getByText('All active Champions and Gatekeepers are already members.')).toBeTruthy()
  })
})

// The forms' sheets close on success; the message must outlive them.
function InSheet({ form }: { form: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(true)
  const close = () => setOpen(false)
  return open ? h(SideSheet, { title: 'Sheet', onClose: close, children: form(close) }) : null
}
/** Opens a picker, types, waits for the server's answer (HMM-632), and picks the first match. */
async function pick(name: RegExp, text: string) {
  fireEvent.click(screen.getByRole('button', { name }))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: text } })
  await screen.findByRole('option', { name: new RegExp(text, 'i') })
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Enter' })
}

describe('grant an exception', () => {
  const open = () => mount(h(InSheet, { form: close => h(NewExceptionForm, { hasPeople: true, permissions, roleDefaults: null, onClose: close }) }))
  const grant = async () => { await pick(/^Person/, 'ana'); fireEvent.click(screen.getByRole('checkbox')); await click(/Grant exception/) }

  it('all saved → the sheet closes and the message stays', async () => {
    actions.grantIndividualExceptionAction.mockResolvedValue({ success: true, allSaved: true, summary: ['Allowed: Bulk import.'] })
    open(); await grant()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(message()).toBe('Exception granted')
  })
  it('partly saved → the sheet stays with its summary, no message', async () => {
    actions.grantIndividualExceptionAction.mockResolvedValue({ success: true, allSaved: false, summary: ['Skipped: Bulk import.'] })
    open(); await grant()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Skipped: Bulk import.')).toBeTruthy()
    expect(message()).toBe('')
  })
  it('not saved → the error, no message', async () => {
    actions.grantIndividualExceptionAction.mockResolvedValue({ error: 'Nothing was changed.', summary: [] })
    open(); await grant()
    expect(alertText()).toContain('Nothing was changed.')
    expect(message()).toBe('')
  })
})

describe('create a delegation', () => {
  // HMM-624: the delegate shares the delegator's role and club (searchDelegatesAction above).
  const open = () => mount(h(InSheet, { form: close => h(DelegationSheetForm, { hasPeople: true, onClose: close }) }))
  const create = async () => {
    await pick(/^Delegator/, 'ana'); await pick(/^Delegate /, 'ben')
    fireEvent.change(screen.getByLabelText(/^Starts/), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText(/^Ends/), { target: { value: '2026-12-05' } })
    await click(/Create delegation/)
  }
  it('saved → the sheet closes and the message stays', async () => {
    actions.createDelegationAction.mockResolvedValue({ success: true })
    open(); await create()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(message()).toBe('Delegation created')
  })
  it('not saved → the error, no message', async () => {
    actions.createDelegationAction.mockResolvedValue({ error: ERROR })
    open(); await create()
    expect(alertText()).toContain(ERROR)
    expect(message()).toBe('')
  })
})

// These two succeed by redirecting, so where the redirect goes decides.
describe('create a group', () => {
  const create = async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mount(h(NewGroupForm, { onClose: () => {} }))
    fireEvent.change(screen.getByLabelText(/^Group name/), { target: { value: 'ZZ Group' } })
    await click(/Create group/)
  }
  it('saved (opens the new group) → the message', async () => {
    actions.createGroupAction.mockRejectedValue(redirectTo('/super-admin/permissions/groups/g1'))
    await create()
    expect(message()).toBe('Group created')
  })
  it('sent to sign in → no message', async () => {
    actions.createGroupAction.mockRejectedValue(redirectTo(SIGN_IN))
    await create()
    expect(message()).toBe('')
  })
  it('not saved → the error, no message', async () => {
    actions.createGroupAction.mockResolvedValue({ error: ERROR })
    await create()
    expect(alertText()).toContain(ERROR)
    expect(message()).toBe('')
  })
})

describe('archive a group', () => {
  const archive = async () => {
    mount(h(GroupArchiveButton, { groupId: 'g1', groupName: 'ZZ Group' }))
    await click(/Archive group/); await click(/Yes, archive/)
  }
  it('saved (back to the Groups tab) → the message', async () => {
    actions.archiveGroupAction.mockRejectedValue(redirectTo('/super-admin/permissions/groups'))
    await archive()
    expect(message()).toBe('Group archived')
  })
  it('sent to sign in → no message', async () => {
    actions.archiveGroupAction.mockRejectedValue(redirectTo(SIGN_IN))
    await archive()
    expect(message()).toBe('')
  })
  it('not saved → the error, no message', async () => {
    actions.archiveGroupAction.mockResolvedValue({ error: ERROR })
    await archive()
    expect(alertText()).toContain(ERROR)
    expect(message()).toBe('')
  })
})

it('reads where a redirect goes', () => {
  expect(redirectPath(redirectTo('/a/b?x=1;2'))).toBe('/a/b?x=1;2')
  expect(redirectPath(new Error('offline'))).toBeNull()
})

it('the message lives in the layout, around both the page and its sheets', () => {
  const layout = readFileSync('app/(dashboard)/super-admin/permissions/layout.tsx', 'utf8')
  expect(layout).toMatch(/<SavedMessageProvider>\s*\{children\}\s*\{modal\}\s*<\/SavedMessageProvider>/)
})
