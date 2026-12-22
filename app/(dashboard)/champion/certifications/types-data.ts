import 'server-only'
import type { createClient } from '@/lib/supabase/server'
import { certCan, loadTypes, waitingReviewCount } from '@/lib/certifications.server'
import { loadCertificationFigures } from '@/components/certifications/certification-figures-card'
import type { CertificationTypeRow } from '@/lib/certification-types'
import { clubTypeFigures, type ClubTypeFigures } from './types-figures'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/**
 * Everything the Champion Types tab shows (Champion redesign 8):
 *  - types: null without permission to view certification types;
 *  - waiting: null without permission to review (as the Reviews tab);
 *  - club: holders and the people figure, the same club figures as the
 *    Champion dashboard; null without permission to view Gatekeepers'
 *    certifications (as before, the column and figure are left out then).
 */
export async function loadChampionTypes(supabase: ServerClient): Promise<{
  types: CertificationTypeRow[] | null
  waiting: number | null
  club: ClubTypeFigures | null
}> {
  const [typesAllowed, journeyAllowed, waiting] = await Promise.all([
    certCan(supabase, 'certifications.types.view'),
    certCan(supabase, 'certifications.journey.view'),
    waitingReviewCount(supabase),
  ])
  const [types, club] = await Promise.all([
    typesAllowed ? loadTypes(supabase) : Promise.resolve(null),
    journeyAllowed ? loadClubFigures(supabase) : Promise.resolve(null),
  ])
  return { types, waiting, club }
}

// The Champion's club figures, from the same shared loader as the Champion
// dashboard (every active Gatekeeper and Champion of the club, so the two pages
// agree). That loader checks the club is the signed-in user's own and returns
// counts only; the Champion's own club is looked up with their own session.
async function loadClubFigures(supabase: ServerClient): Promise<ClubTypeFigures | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: me } = await supabase.from('profiles').select('club_id').eq('id', user.id).single()
  if (!me?.club_id) return null
  const figures = await loadCertificationFigures({ kind: 'club', clubId: me.club_id })
  return figures && clubTypeFigures(figures)
}
