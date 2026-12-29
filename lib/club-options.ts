// HMM-W27: the clubs offered when editing a person. Active clubs, plus the
// person's own club if it's paused, marked so the form shows "(paused)".
// Without it, a paused club wasn't in the list and the browser quietly
// picked another club, so saving moved the person.
export function editClubOptions<T extends { id: string; is_active: boolean }>(
  clubs: T[],
  currentClubId: string | null,
): (Omit<T, 'is_active'> & { paused?: boolean })[] {
  return clubs
    .filter(c => c.is_active || c.id === currentClubId)
    .map(({ is_active, ...rest }) => (is_active ? rest : { ...rest, paused: true }))
}
