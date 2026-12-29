// HMM-624: who may cover whom in a delegation (Story 9.4). A Super Admin (no
// club) can only be covered by another active Super Admin; anyone else only by
// an active person with the same role in the same club. Used by the Create
// delegation form (to offer only qualifying people) and by
// createDelegationAction (to refuse anything else). The database checks the
// same rule (migration 20261230000010). Pure, so it can be unit-tested.

export type DelegationParty = {
  id: string
  role: string
  club_id?: string | null
  is_active?: boolean | null
}

const ROLE_LABEL: Record<string, string> = { champion: 'Champion', gatekeeper: 'Gatekeeper' }

export const SUPER_ADMIN_COVER = 'A Super Admin can only be covered by another active Super Admin.'

/** The message for a covering person who doesn't qualify for this delegator. */
export function coverRuleMessage(delegatorRole: string): string {
  if (delegatorRole === 'super_admin') return SUPER_ADMIN_COVER
  const role = ROLE_LABEL[delegatorRole]
  return role ? `The covering person must be an active ${role} in the same club.` : 'The covering person must have the same role in the same club.'
}

/** Whether `delegate` may cover `delegator`. */
export function canCover(delegator: DelegationParty, delegate: DelegationParty): boolean {
  if (delegator.id === delegate.id) return false
  if (delegate.is_active === false) return false
  if (delegate.role !== delegator.role) return false
  if (delegator.role === 'super_admin') return true
  return !!delegator.club_id && delegate.club_id === delegator.club_id
}

/** Null when the pair is allowed, otherwise the message to show on the covering-person field. */
export function delegationRuleError(delegator: DelegationParty, delegate: DelegationParty | null): string | null {
  if (!delegate) return coverRuleMessage(delegator.role)
  return canCover(delegator, delegate) ? null : coverRuleMessage(delegator.role)
}

/** The people who may cover this delegator. Everyone (but the delegator) until one is picked. */
export function qualifyingDelegates<T extends DelegationParty>(people: T[], delegator: DelegationParty | null): T[] {
  if (!delegator) return people
  return people.filter(p => canCover(delegator, p))
}

/** The help line under the covering-person picker. */
export function coverHelp(delegator: DelegationParty | null): string {
  if (!delegator) return 'The covering person must have the same role in the same club. Pick the delegator first.'
  if (delegator.role === 'super_admin') return 'Only other active Super Admins can cover a Super Admin.'
  const role = ROLE_LABEL[delegator.role] ?? 'person'
  return `Only active ${role}s in the same club as the delegator are listed.`
}
