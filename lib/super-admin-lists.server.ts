import 'server-only'
// The Super Admin Clubs, Champions and Gatekeepers lists: how each one's
// search and filters become a database query. The list pages (one page of
// rows) and the CSV exports (every matching row, HMM-164) both use these, so
// a download always holds exactly what the list shows across all its pages.

import { createClient } from '@/lib/supabase/server'
import { loadCertSummary, type CertSummary } from '@/lib/cert-summary.server'
import { matchesCertFilter, personCertStatus } from '@/lib/cert-summary'
import { orIlikeContains } from '@/lib/search-filter'

type ServerClient = Awaited<ReturnType<typeof createClient>>

// An id no row has, for "filter by something that matches nobody".
export const NO_MATCH_ID = '00000000-0000-0000-0000-000000000000'

// The filters are applied to a query the caller has already started
// (`supabase.from(…).select(…)`), so the caller keeps its own column list and
// row types. `Q` is passed straight through: checking the Supabase builder's
// full type against a constraint here makes the type checker run out of memory.
type Filterable = {
  eq(column: string, value: unknown): Filterable
  in(column: string, values: readonly unknown[]): Filterable
  ilike(column: string, pattern: string): Filterable
  or(filters: string): Filterable
}
const asFilterable = <Q>(query: Q) => query as unknown as Filterable
const asQuery = <Q>(query: Filterable) => query as unknown as Q

// ── Clubs ────────────────────────────────────────────────────────────────────
export type ClubListFilters = { q?: string; status?: string }

/** Filters a query on `clubs`. */
export function applyClubFilters<Q>(start: Q, f: ClubListFilters): Q {
  let query = asFilterable(start)
  if (f.q) query = query.ilike('name', `%${f.q}%`)
  if (f.status === 'active') query = query.eq('is_active', true)
  if (f.status === 'inactive') query = query.eq('is_active', false)
  return asQuery<Q>(query)
}

// ── Champions ────────────────────────────────────────────────────────────────
export type ChampionListFilters = { q?: string; club?: string; status?: string; cert?: string; cstatus?: string }

// Certification filters (Story 10.12 Sc01) narrow the list to matching ids
// before paging. Only Champions' certificates are read for that, never
// everyone's (HMM-457). `ids` is null when no certification filter is set.
export async function championCertFilter(supabase: ServerClient, f: ChampionListFilters): Promise<{ ids: string[] | null; summary: CertSummary | null }> {
  if (!f.cert && !f.cstatus) return { ids: null, summary: null }
  const { data: all, error } = await supabase.from('profiles').select('id').eq('role', 'champion')
  if (error) throw new Error(`Could not read Champions: ${error.message}`)
  const championIds = (all ?? []).map((r: { id: string }) => r.id)
  const summary = await loadCertSummary(supabase, championIds)
  return { ids: championIds.filter(id => matchesCertFilter(summary.byHolder.get(id) ?? [], f.cert, f.cstatus)), summary }
}

/** Filters a query on `profiles` to the Champions the list shows. `certIds` from championCertFilter. */
export function applyChampionFilters<Q>(start: Q, f: ChampionListFilters, certIds: string[] | null): Q {
  let query = asFilterable(start).eq('role', 'champion')
  if (f.q) query = query.ilike('full_name', `%${f.q}%`)
  if (f.club) query = query.eq('club_id', f.club)
  if (f.status === 'active') query = query.eq('is_active', true)
  if (f.status === 'inactive') query = query.eq('is_active', false)
  if (certIds) query = query.in('id', certIds.length ? certIds : [NO_MATCH_ID])
  return asQuery<Q>(query)
}

// ── Gatekeepers ──────────────────────────────────────────────────────────────
export type GatekeeperListFilters = { q?: string; club?: string; status?: string; champion?: string; cert?: string; cstatus?: string }

export const GATEKEEPER_SEARCH_COLUMNS = ['full_name', 'email', 'phone', 'gatekeeper_code'] as const

/** The club of the chosen (active) Champion, NO_MATCH_ID if there's no such Champion, or null with no Champion filter. */
export function championClubId(champions: { id: string; club_id: string | null }[], championId: string | undefined): string | null {
  if (!championId) return null
  return champions.find(c => c.id === championId)?.club_id ?? NO_MATCH_ID
}

// Filters a query on `profiles` to Gatekeepers, with the search, club and
// Champion filters. HMM-463: the typed text is plain text, never part of the
// filter itself.
export function applyGatekeeperFilters<Q>(start: Q, f: GatekeeperListFilters, champClubId: string | null): Q {
  let query = asFilterable(start).eq('role', 'gatekeeper')
  const search = orIlikeContains(GATEKEEPER_SEARCH_COLUMNS, f.q)
  if (search) query = query.or(search)
  if (f.club) query = query.eq('club_id', f.club)
  if (champClubId) query = query.eq('club_id', champClubId)
  return asQuery<Q>(query)
}

/** Status and certification filters are worked out from the certificates, not by the database. */
export function hasGatekeeperCertFilters(f: GatekeeperListFilters): boolean {
  return !!(f.status || f.cert || f.cstatus)
}

// Status = one certification status across all of the person's current certificates.
export function matchesGatekeeperCertFilters(g: { id: string; is_active: boolean }, summary: CertSummary, f: GatekeeperListFilters): boolean {
  const certs = summary.byHolder.get(g.id)
  if (f.status && personCertStatus(g.is_active, certs) !== f.status) return false
  return matchesCertFilter(certs ?? [], f.cert, f.cstatus)
}
