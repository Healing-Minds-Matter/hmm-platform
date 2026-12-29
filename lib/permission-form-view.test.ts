import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { coverDays, delegationSummary, groupPeople, pickerStatus, roleDefaultHint, searchPeople, searchStatus, type PersonOption } from './permission-form-view'

const ana: PersonOption = { id: '1', full_name: 'ZZ Ana Perera', role: 'champion' }
const ben: PersonOption = { id: '2', full_name: 'ZZ Ben Silva', role: 'gatekeeper' }
const cara: PersonOption = { id: '3', full_name: 'ZZ Cara Perera', role: 'gatekeeper' }
const people = [ben, ana, cara]
const ids = (list: PersonOption[]) => list.map(p => p.id)

describe('finding a person', () => {
  it('matches part of a name, case and extra spaces ignored', () => {
    expect(ids(searchPeople(people, 'PERERA'))).toEqual(['1', '3'])
    expect(ids(searchPeople(people, '  ben '))).toEqual(['2'])
  })

  it('matches words in any order, and the role', () => {
    expect(ids(searchPeople(people, 'perera cara'))).toEqual(['3'])
    expect(ids(searchPeople(people, 'gatekeeper perera'))).toEqual(['3'])
  })

  it('keeps everyone with no search, nobody with no match', () => {
    expect(searchPeople(people, '  ')).toHaveLength(3)
    expect(searchPeople(people, 'nobody')).toEqual([])
  })

  it('lists Champions first and leaves out an empty group', () => {
    expect(groupPeople(people).map(g => [g.title, ids(g.people)])).toEqual([['Champions', ['1']], ['Gatekeepers', ['2', '3']]])
    expect(groupPeople([ben]).map(g => g.title)).toEqual(['Gatekeepers'])
  })

  it('says how many match', () => {
    expect(searchStatus('', 3)).toBe('')
    expect(searchStatus('a', 1)).toBe('1 person matches.')
    expect(searchStatus('a', 2)).toBe('2 people match.')
    expect(searchStatus(' zz9 ', 0)).toBe('No active Champion or Gatekeeper matches “zz9”.')
  })
})

describe('role default hint', () => {
  const defaults = [
    { role: 'champion', permission: 'bulk_import', is_enabled: true },
    { role: 'gatekeeper', permission: 'bulk_import', is_enabled: false },
  ]
  it('follows the chosen person’s role', () => {
    expect(roleDefaultHint(defaults, 'champion', 'bulk_import')).toBe('Role default: Allow')
    expect(roleDefaultHint(defaults, 'gatekeeper', 'bulk_import')).toBe('Role default: Deny')
  })
  it('reads a missing default as Deny, as the Role defaults tab does', () => {
    expect(roleDefaultHint(defaults, 'champion', 'other')).toBe('Role default: Deny')
  })
  it('shows nothing before a person is chosen or when the defaults didn’t load', () => {
    expect(roleDefaultHint(defaults, undefined, 'bulk_import')).toBeNull()
    expect(roleDefaultHint(null, 'champion', 'bulk_import')).toBeNull()
  })
})

describe('delegation summary', () => {
  it('counts the first and last day', () => {
    expect(coverDays('2026-12-01', '2026-12-05')).toBe(5)
    expect(coverDays('2026-12-31', '2027-01-01')).toBe(2)
    expect(coverDays('2028-02-28', '2028-03-01')).toBe(3) // leap year
  })
  it('gives no count for dates that can’t be saved', () => {
    expect(coverDays('', '2026-12-05')).toBeNull()
    expect(coverDays('2026-12-05', '2026-12-05')).toBeNull()
    expect(coverDays('2026-12-05', '2026-12-01')).toBeNull()
  })
  it('says who gets whose access, the right way round', () => {
    expect(delegationSummary(ana, ben, '2026-12-01', '2026-12-05')).toBe('ZZ Ben Silva will also have ZZ Ana Perera’s access (Champion). For 5 days.')
    expect(delegationSummary(ana, ben, '2026-12-01', '')).toBe('ZZ Ben Silva will also have ZZ Ana Perera’s access (Champion).')
  })
  it('waits for two different people', () => {
    expect(delegationSummary(ana, null, '2026-12-01', '2026-12-05')).toBeNull()
    expect(delegationSummary(ana, ana, '2026-12-01', '2026-12-05')).toBeNull()
  })
})

// The extras are display only: the page must keep using the same actions and
// field names, and must not write to the database itself.
describe('permission actions are unchanged', () => {
  const DIR = 'app/(dashboard)/super-admin/permissions/'
  const read = (f: string) => readFileSync(DIR + f, 'utf8')

  it.each([
    ['exceptions/new/new-exception-form.tsx', 'useActionState(grantIndividualExceptionAction, null)'],
    ['delegations/new/delegation-sheet-form.tsx', 'useActionState(createDelegationAction, null)'],
    ['exceptions/exception-revoke-button.tsx', 'revokeIndividualExceptionAction'],
    ['delegations/delegation-end-button.tsx', 'endDelegationAction'],
    ['role-default-toggle.tsx', 'updateRoleDefaultAction'],
    ['groups/[id]/group-member-add-form.tsx', 'addGroupMemberAction'],
  ])('%s calls its action', (file, call) => {
    expect(read(file)).toContain(call)
    expect(read(file)).toContain("from '@/actions/permissions'")
  })

  it('sends the same fields', () => {
    const exception = read('exceptions/new/new-exception-form.tsx')
    for (const name of ['user_id', 'is_enabled', 'permissions']) expect(exception).toContain(`name="${name}"`)
    const delegation = read('delegations/new/delegation-sheet-form.tsx')
    for (const name of ['delegator_id', 'delegate_id', 'starts_at', 'ends_at']) expect(delegation).toContain(`name="${name}"`)
  })

  it('only reads the role defaults', () => {
    for (const file of ['exceptions/new/page.tsx', '@modal/(.)exceptions/new/page.tsx']) {
      expect(read(file)).toContain('role, permission, is_enabled')
      expect(read(file)).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/)
    }
    expect(read('person-picker.tsx')).not.toMatch(/@\/actions|supabase|fetch\(/)
  })
})

// HMM-632: pickers search on the server and show at most 25 at a time.
describe('pickerStatus', () => {
  it('nudges to type more when the search stopped at its limit', () => {
    expect(pickerStatus('', 3)).toBe('')
    expect(pickerStatus('', 25)).toBe('Showing the first 25. Type a name or email to find others.')
    expect(pickerStatus('an', 2)).toBe('2 people match.')
    expect(pickerStatus('an', 25)).toBe('25 people match (the first 25; type more to narrow it down).')
    expect(pickerStatus('zz', 0)).toBe('No active Champion or Gatekeeper matches “zz”.')
  })
})
