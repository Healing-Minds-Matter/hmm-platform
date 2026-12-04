import type { SupabaseClient } from '@supabase/supabase-js'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { certifiedFigures } from '@/lib/cert-summary'
import { EVENT_CLUBS_EMBED, isEventForClub, type WithEventClubs } from '@/lib/event-clubs'
import type { ClubListRow } from '@/lib/club-list'
import { fetchAllRows } from '@/lib/fetch-all-rows'

/**
 * Every club with the Clubs list's figures (portal redesign, Dec 2026):
 * active Champions' names, active Gatekeepers, and how many active Champions
 * and Gatekeepers hold a current certificate. Same rules as before the redesign.
 * Also the quick-view panel's extra figures, with the same rules as the club
 * page ([id]/page.tsx): every Gatekeeper (active or not), people expiring soon,
 * upcoming events for the club or all clubs, and the contact details.
 */
export async function loadClubListRows(supabase: SupabaseClient): Promise<ClubListRow[]> {
  // People and events are read in batches so nobody past 1,000 is left out of
  // the figures (HMM-442).
  const [{ data: clubs }, champRows, gkRows, { byHolder }, events] = await Promise.all([
    supabase.from('clubs').select('id, club_code, name, location, district, is_active, created_at, contact_email, contact_phone'),
    fetchAllRows<{ id: string; club_id: string | null; full_name: string }>((from, to) => supabase
      .from('profiles').select('id, club_id, full_name').eq('role', 'champion').eq('is_active', true).not('club_id', 'is', null)
      .order('full_name').order('id').range(from, to)),
    fetchAllRows<{ id: string; club_id: string | null; is_active: boolean }>((from, to) => supabase
      .from('profiles').select('id, club_id, is_active').eq('role', 'gatekeeper').not('club_id', 'is', null)
      .order('id').range(from, to)),
    loadCertSummary(supabase),
    fetchAllRows<WithEventClubs>((from, to) => supabase
      .from('events').select(`id, ${EVENT_CLUBS_EMBED}`).eq('is_cancelled', false).gt('starts_at', new Date().toISOString())
      .order('id').range(from, to) as unknown as PromiseLike<{ data: WithEventClubs[] | null; error: { message: string } | null }>),
  ])

  const championsByClub = new Map<string, string[]>()
  const peopleByClub = new Map<string, string[]>()
  const gatekeepersByClub = new Map<string, number>()
  const allGatekeepersByClub = new Map<string, number>()
  for (const c of champRows) {
    if (!c.club_id) continue
    championsByClub.set(c.club_id, [...(championsByClub.get(c.club_id) ?? []), c.full_name])
    peopleByClub.set(c.club_id, [...(peopleByClub.get(c.club_id) ?? []), c.id])
  }
  for (const g of gkRows) {
    if (!g.club_id) continue
    allGatekeepersByClub.set(g.club_id, (allGatekeepersByClub.get(g.club_id) ?? 0) + 1)
    if (!g.is_active) continue
    gatekeepersByClub.set(g.club_id, (gatekeepersByClub.get(g.club_id) ?? 0) + 1)
    peopleByClub.set(g.club_id, [...(peopleByClub.get(g.club_id) ?? []), g.id])
  }
  const upcoming: WithEventClubs[] = events

  // Certified: of each club's active Champions and Gatekeepers, how many hold
  // at least one current certificate, of any type, that is valid or expiring soon.
  return (clubs ?? []).map(c => {
    const { certified, expiringSoon, total } = certifiedFigures(byHolder, peopleByClub.get(c.id) ?? [])
    return {
      ...c,
      champions: championsByClub.get(c.id) ?? [],
      gatekeepers: gatekeepersByClub.get(c.id) ?? 0,
      certified,
      people: total,
      allGatekeepers: allGatekeepersByClub.get(c.id) ?? 0,
      expiringSoon,
      upcomingEvents: upcoming.filter(e => isEventForClub(e, c.id)).length,
    }
  })
}
