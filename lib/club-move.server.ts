import type { SupabaseClient } from '@supabase/supabase-js'

// HMM-W27: moving a person to another club when editing them.
// - The new club must be active.
// - If their own club is paused, the move must come from a form that started
//   on their own club (original_club_id). Otherwise the form didn't show
//   their club, and the "change" wasn't chosen on purpose.
// Returns a message for the club field, or null when the move is fine (or
// there's no move).
export async function clubMoveError(
  supabase: SupabaseClient,
  currentClubId: string | null,
  newClubId: string,
  originalClubId: FormDataEntryValue | null,
): Promise<string | null> {
  if (newClubId === currentClubId) return null
  const ids = currentClubId ? [newClubId, currentClubId] : [newClubId]
  const { data } = await supabase.from('clubs').select('id, name, is_active').in('id', ids)
  const clubs = new Map((data ?? []).map(c => [c.id as string, c as { id: string; name: string; is_active: boolean }]))
  const target = clubs.get(newClubId)
  if (!target) return 'Club not found.'
  if (!target.is_active) return `Club "${target.name}" is currently inactive. Reactivate the club first or assign an active club.`
  const own = currentClubId ? clubs.get(currentClubId) : undefined
  if (own && !own.is_active && originalClubId !== currentClubId) {
    return `Their club, ${own.name}, is paused. Choose the new club again if you mean to move them, or keep ${own.name}.`
  }
  return null
}
