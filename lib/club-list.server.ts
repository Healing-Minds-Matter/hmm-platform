import type { SupabaseClient } from '@supabase/supabase-js'
import { EVENT_CLUBS_EMBED, isEventForClub, type WithEventClubs } from '@/lib/event-clubs'
import type { ClubListRow } from '@/lib/club-list'
import type { ClubFigures } from '@/lib/club-figures'
import { fetchAllRows, inBatches } from '@/lib/fetch-all-rows'

type Rows<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/**
 * Every club with the Clubs list's figures (portal redesign, Dec 2026):
 * active Champions' names, active Gatekeepers, and how many active Champions
 * and Gatekeepers hold a current certificate. Same rules as before the redesign.
 * Also the quick-view panel's extra figures, with the same rules as the club
 * page ([id]/page.tsx): every Gatekeeper (active or not), people expiring soon,
 * upcoming events for the club or all clubs, and the contact details.
 *
 * HMM-457: the database counts each club's active Gatekeepers, people and
 * certified people (club_list_figures; the page calls loadClubFigures), so every
 * Gatekeeper and certificate is no longer loaded just to count them. The two
 * quick-view extras only read the few rows they need: inactive Gatekeepers,
 * and the holders of certificates that are expiring soon.
 */
export type ClubBase = Pick<ClubListRow, 'id' | 'club_code' | 'name' | 'location' | 'district' | 'is_active' | 'created_at' | 'contact_email' | 'contact_phone'>

/** Every club, for the Clubs list. The page then asks the database for the
 *  clubs' figures (loadClubFigures) and passes both to loadClubListRows. */
export async function loadClubs(supabase: SupabaseClient): Promise<ClubBase[]> {
  const { data, error } = await supabase
    .from('clubs').select('id, club_code, name, location, district, is_active, created_at, contact_email, contact_phone')
  if (error) throw new Error(`Could not read the clubs: ${error.message}`)
  return (data as ClubBase[] | null) ?? []
}

export async function loadClubListRows(supabase: SupabaseClient, clubList: ClubBase[], figures: Map<string, ClubFigures>): Promise<ClubListRow[]> {
  // Champions and events are read in batches so nobody past 1,000 is left out (HMM-442).
  const [champRows, inactiveGkRows, expiringSoonByClub, events] = await Promise.all([
    fetchAllRows<{ id: string; club_id: string | null; full_name: string }>((from, to) => supabase
      .from('profiles').select('id, club_id, full_name').eq('role', 'champion').eq('is_active', true).not('club_id', 'is', null)
      .order('full_name').order('id').range(from, to)),
    fetchAllRows<{ club_id: string | null }>((from, to) => supabase
      .from('profiles').select('club_id').eq('role', 'gatekeeper').eq('is_active', false).not('club_id', 'is', null)
      .order('id').range(from, to)),
    expiringSoonPeopleByClub(supabase),
    fetchAllRows<WithEventClubs>((from, to) => supabase
      .from('events').select(`id, ${EVENT_CLUBS_EMBED}`).eq('is_cancelled', false).gt('starts_at', new Date().toISOString())
      .order('id').range(from, to) as unknown as Rows<WithEventClubs>),
  ])

  const championsByClub = new Map<string, string[]>()
  for (const c of champRows) {
    if (!c.club_id) continue
    championsByClub.set(c.club_id, [...(championsByClub.get(c.club_id) ?? []), c.full_name])
  }
  const inactiveGatekeepersByClub = new Map<string, number>()
  for (const g of inactiveGkRows) {
    if (g.club_id) inactiveGatekeepersByClub.set(g.club_id, (inactiveGatekeepersByClub.get(g.club_id) ?? 0) + 1)
  }

  // Certified: of each club's active Champions and Gatekeepers, how many hold
  // at least one current certificate, of any type, that is valid or expiring soon.
  return clubList.map(c => {
    const f = figures.get(c.id)
    const gatekeepers = f?.gatekeepers ?? 0
    return {
      ...c,
      champions: championsByClub.get(c.id) ?? [],
      gatekeepers,
      certified: f?.certified ?? 0,
      people: f?.people ?? 0,
      allGatekeepers: gatekeepers + (inactiveGatekeepersByClub.get(c.id) ?? 0),
      expiringSoon: expiringSoonByClub.get(c.id) ?? 0,
      upcomingEvents: events.filter(e => isEventForClub(e, c.id)).length,
    }
  })
}

/**
 * Active Champions and Gatekeepers per club whose certificates are all
 * expiring soon: they hold a current one that is expiring soon and none that
 * is valid (the "expiring_soon" person status in lib/cert-summary.ts).
 */
async function expiringSoonPeopleByClub(supabase: SupabaseClient): Promise<Map<string, number>> {
  const current = (status: 'valid' | 'expiring_soon', ids?: string[]) => fetchAllRows<{ holder_id: string }>((from, to) => {
    let q = supabase.from('certificate_statuses').select('holder_id').eq('is_current', true).is('removed_at', null).eq('status', status)
    if (ids) q = q.in('holder_id', ids)
    return q.order('id').range(from, to)
  })
  const soon = [...new Set((await current('expiring_soon')).map(r => r.holder_id))]
  if (!soon.length) return new Map()
  const batches = inBatches(soon)
  const valid = new Set((await Promise.all(batches.map(ids => current('valid', ids)))).flat().map(r => r.holder_id))
  const onlySoon = soon.filter(id => !valid.has(id))
  if (!onlySoon.length) return new Map()
  const people = (await Promise.all(inBatches(onlySoon).map(ids => fetchAllRows<{ club_id: string | null }>((from, to) => supabase
    .from('profiles').select('club_id').in('id', ids).eq('is_active', true).in('role', ['champion', 'gatekeeper']).not('club_id', 'is', null)
    .order('id').range(from, to))))).flat()
  const byClub = new Map<string, number>()
  for (const p of people) if (p.club_id) byClub.set(p.club_id, (byClub.get(p.club_id) ?? 0) + 1)
  return byClub
}
