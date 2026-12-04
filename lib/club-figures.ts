// Per-club counts for the Super Admin Clubs and Champions lists, counted by
// the database (club_list_figures(), Release Readiness row V, HMM-457)
// instead of loading every Gatekeeper and certificate.

export type ClubFigures = {
  gatekeepers: number // active Gatekeepers
  people: number // active Champions and Gatekeepers
  certified: number // of those, holding a current valid or expiring-soon certificate
}

type Row = { club_id: string; gatekeepers: number | string; people: number | string; certified: number | string }
type Rpc = (fn: 'club_list_figures', args: { p_club_ids: string[] }) => PromiseLike<{ data: unknown; error: { message: string } | null }>

// Clubs with no active members are left out, so look them up with `?? 0`.
// An error throws: a page that fails is better than numbers that are quietly wrong.
export async function loadClubFigures(supabase: { rpc: Rpc }, clubIds: string[]): Promise<Map<string, ClubFigures>> {
  if (!clubIds.length) return new Map()
  const { data, error } = await supabase.rpc('club_list_figures', { p_club_ids: clubIds })
  if (error) throw new Error(`Could not count club members: ${error.message}`)
  return new Map(((data ?? []) as Row[]).map(r => [r.club_id, {
    gatekeepers: Number(r.gatekeepers),
    people: Number(r.people),
    certified: Number(r.certified),
  }]))
}

// Certified as a whole percentage, or null when the club has nobody to count.
export function certifiedPct(f: ClubFigures | undefined): number | null {
  return f && f.people > 0 ? Math.round((f.certified / f.people) * 100) : null
}
