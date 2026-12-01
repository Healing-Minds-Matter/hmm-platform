import type { SupabaseClient } from '@supabase/supabase-js'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { certifiedFigures } from '@/lib/cert-summary'
import type { ClubListRow } from '@/lib/club-list'

/**
 * Every club with the Clubs list's figures (portal redesign, Dec 2026):
 * active Champions' names, active Gatekeepers, and how many active Champions
 * and Gatekeepers hold a current certificate. Same rules as before the redesign.
 */
export async function loadClubListRows(supabase: SupabaseClient): Promise<ClubListRow[]> {
  const [{ data: clubs }, { data: champRows }, { data: gkRows }, { byHolder }] = await Promise.all([
    supabase.from('clubs').select('id, club_code, name, location, district, is_active, created_at'),
    supabase.from('profiles').select('id, club_id, full_name').eq('role', 'champion').eq('is_active', true).not('club_id', 'is', null).order('full_name'),
    supabase.from('profiles').select('id, club_id').eq('role', 'gatekeeper').eq('is_active', true).not('club_id', 'is', null),
    loadCertSummary(supabase),
  ])

  const championsByClub = new Map<string, string[]>()
  const peopleByClub = new Map<string, string[]>()
  const gatekeepersByClub = new Map<string, number>()
  for (const c of champRows ?? []) {
    if (!c.club_id) continue
    championsByClub.set(c.club_id, [...(championsByClub.get(c.club_id) ?? []), c.full_name])
    peopleByClub.set(c.club_id, [...(peopleByClub.get(c.club_id) ?? []), c.id])
  }
  for (const g of gkRows ?? []) {
    if (!g.club_id) continue
    gatekeepersByClub.set(g.club_id, (gatekeepersByClub.get(g.club_id) ?? 0) + 1)
    peopleByClub.set(g.club_id, [...(peopleByClub.get(g.club_id) ?? []), g.id])
  }

  // Certified: of each club's active Champions and Gatekeepers, how many hold
  // at least one current certificate, of any type, that is valid or expiring soon.
  return (clubs ?? []).map(c => {
    const { certified, total } = certifiedFigures(byHolder, peopleByClub.get(c.id) ?? [])
    return {
      ...c,
      champions: championsByClub.get(c.id) ?? [],
      gatekeepers: gatekeepersByClub.get(c.id) ?? 0,
      certified,
      people: total,
    }
  })
}
