import 'server-only'
import type { createClient } from '@/lib/supabase/server'
import { certCan, loadTypes, waitingReviewCount } from '@/lib/certifications.server'
import { CURRENT_CERT_COLUMNS, type CurrentCert } from '@/lib/cert-summary'
import { fetchAllRows, inBatches } from '@/lib/fetch-all-rows'
import type { CertificationTypeRow } from '@/lib/certification-types'
import { clubTypeFigures, type ClubTypeFigures } from './types-figures'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/**
 * Everything the Champion Types tab shows (Champion redesign 8), read with the
 * signed-in Champion's own session and access rules only:
 *  - types: null without permission to view certification types;
 *  - waiting: null without permission to review (as the Reviews tab);
 *  - club: holders and the people figure, null without permission to view
 *    Gatekeepers' certifications (their certificates can't be read then, so
 *    any count would be wrong).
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

// The Champion's club: the active Champions and Gatekeepers their access rules
// let them read (their Gatekeepers, and themselves) and those people's current
// certificates. Read in batches, so nobody past 1,000 is left out (HMM-442).
async function loadClubFigures(supabase: ServerClient): Promise<ClubTypeFigures | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: me } = await supabase.from('profiles').select('club_id').eq('id', user.id).single()
  if (!me?.club_id) return null
  const people = (await fetchAllRows<{ id: string }>((from, to) =>
    supabase.from('profiles').select('id').in('role', ['champion', 'gatekeeper']).eq('club_id', me.club_id).eq('is_active', true)
      .order('id').range(from, to))).map(p => p.id)
  const certs = await Promise.all(inBatches(people).map(ids => fetchAllRows<CurrentCert>((from, to) =>
    supabase.from('certificate_statuses').select(CURRENT_CERT_COLUMNS).eq('is_current', true).is('removed_at', null).in('holder_id', ids)
      .order('id').range(from, to) as unknown as PromiseLike<{ data: CurrentCert[] | null; error: { message: string } | null }>)))
  return clubTypeFigures(people, certs.flat())
}
