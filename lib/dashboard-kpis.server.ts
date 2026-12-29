import 'server-only'
// Reads what the dashboard's top figures need (lib/dashboard-kpis.ts), with the
// signed-in Super Admin's client so RLS applies as everywhere else.

import { createClient } from '@/lib/supabase/server'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { isoToOrgDateTime, todayDateString } from '@/lib/org-date'
import { dashboardKpis, type DashboardKpis } from '@/lib/dashboard-kpis'
import { fetchAllRows } from '@/lib/fetch-all-rows'

type ServerClient = Awaited<ReturnType<typeof createClient>>

export async function loadDashboardKpis(supabase: ServerClient): Promise<DashboardKpis> {
  const [{ data: clubs }, certs] = await Promise.all([
    supabase.from('clubs').select('id, is_active'),
    loadCertSummary(supabase),
  ])
  const activeClubIds = (clubs ?? []).filter(c => c.is_active).map(c => c.id)

  // HMM-632: read in batches, so nobody past 1,000 is left out of the figures.
  const [gatekeepers, champions] = activeClubIds.length
    ? await Promise.all([
        fetchAllRows<{ id: string }>((from, to) =>
          supabase.from('profiles').select('id').eq('role', 'gatekeeper').eq('is_active', true).in('club_id', activeClubIds)
            .order('id').range(from, to)),
        fetchAllRows<{ id: string; created_at: string }>((from, to) =>
          supabase.from('profiles').select('id, created_at').eq('role', 'champion').eq('is_active', true).in('club_id', activeClubIds)
            .order('id').range(from, to)),
      ])
    : [[], []]

  return dashboardKpis({
    today: todayDateString(),
    clubs: clubs ?? [],
    gatekeeperIds: gatekeepers.map(g => g.id),
    champions: champions.map(c => ({ id: c.id, createdMonth: isoToOrgDateTime(c.created_at).date.slice(0, 7) })),
    certsByHolder: certs.byHolder,
  })
}
