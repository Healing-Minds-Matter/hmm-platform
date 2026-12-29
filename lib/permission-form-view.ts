// Display helpers for the Permissions forms (HMM-479): finding a person by
// name, the "Role default" hint in Add exception and the summary in Create
// delegation. No database or React here, so they can be unit-tested
// (permission-form-view.test.ts). Nothing here decides who can do what.

export type PersonOption = { id: string; full_name: string; role: string }
export type RoleDefault = { role: string; permission: string; is_enabled: boolean }

const ROLE_LABEL: Record<string, string> = { champion: 'Champion', gatekeeper: 'Gatekeeper' }

const words = (text: string): string[] => text.toLowerCase().split(/\s+/).filter(Boolean)

/** People whose name or role contains every word typed, in any order. An empty search keeps everyone. */
export function searchPeople<T extends PersonOption>(people: T[], query: string): T[] {
  const typed = words(query)
  if (typed.length === 0) return people
  return people.filter(p => {
    const text = `${p.full_name} ${ROLE_LABEL[p.role] ?? ''}`.toLowerCase()
    return typed.every(w => text.includes(w))
  })
}

export type PersonGroup<T extends PersonOption = PersonOption> = { role: string; title: string; people: T[] }

/** Champions first, then Gatekeepers; a group with nobody in it is left out. */
export function groupPeople<T extends PersonOption>(people: T[]): PersonGroup<T>[] {
  return [
    { role: 'champion', title: 'Champions' },
    { role: 'gatekeeper', title: 'Gatekeepers' },
  ].map(g => ({ ...g, people: people.filter(p => p.role === g.role) })).filter(g => g.people.length > 0)
}

/** "3 people match." / "No active Champion or Gatekeeper matches “zz”." Empty when nothing is typed. */
export function searchStatus(query: string, count: number): string {
  const q = query.trim()
  if (!q) return ''
  if (count === 0) return `No active Champion or Gatekeeper matches “${q}”.`
  return count === 1 ? '1 person matches.' : `${count} people match.`
}

/**
 * "Role default: Allow" / "Role default: Deny" for one permission. A role with
 * no default set is denied, as on the Role defaults tab. Null (no hint) until a
 * person is chosen, or when the defaults couldn't be loaded.
 */
export function roleDefaultHint(defaults: RoleDefault[] | null, role: string | null | undefined, permission: string): string | null {
  if (!defaults || !role) return null
  const on = defaults.find(d => d.role === role && d.permission === permission)?.is_enabled ?? false
  return `Role default: ${on ? 'Allow' : 'Deny'}`
}

const DAY_MS = 86_400_000

/**
 * How many days a delegation covers, from two date boxes (yyyy-mm-dd). Both
 * the first and the last day count in full. Null unless the end is after the
 * start, which is what saving asks for too.
 */
export function coverDays(start: string, end: string): number | null {
  const a = Date.parse(`${start}T00:00:00Z`)
  const b = Date.parse(`${end}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return null
  return Math.round((b - a) / DAY_MS) + 1
}

/** One plain sentence on what a delegation will do. Null until two different people are chosen. */
export function delegationSummary(delegator: PersonOption | null, delegate: PersonOption | null, start: string, end: string): string | null {
  if (!delegator || !delegate || delegator.id === delegate.id) return null
  const role = ROLE_LABEL[delegator.role]
  const days = coverDays(start, end)
  // "also": the delegate keeps their own access as well.
  return `${delegate.full_name} will also have ${delegator.full_name}’s access${role ? ` (${role})` : ''}.${days ? ` For ${days} days.` : ''}`
}
