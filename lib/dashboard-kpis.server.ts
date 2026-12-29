import 'server-only'
// Reads what the dashboard's top figures need (lib/dashboard-kpis.ts), with the
// signed-in Super Admin's client so RLS applies as everywhere else. A failed
// read throws (HMM-631), so the figures are never shown as 0 by mistake.

import { createClient } from '@/lib/supabase/server'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { isoToOrgDateTime, todayDateString } from '@/lib/org-date'
import { dashboardKpis, type DashboardKpis } from '@/lib/dashboard-kpis'
import { dataOf } from '@/lib/load-error'

type ServerClient = Awaited<ReturnType<typeof createClient>>

export async function loadDashboardKpis(supabase: ServerClient): Promise<DashboardKpis> {
  const [clubs, certs] = await Promise.all([
    supabase.from('clubs').select('id, is_active').then(r => dataOf(r, 'clubs')),
    loadCertSummary(supabase),
  ])
  const activeClubIds = (clubs ?? []).filter(c => c.is_active).map(c => c.id)

  const [gatekeepers, champions] = activeClubIds.length
    ? await Promise.all([
        supabase.from('profiles').select('id').eq('role', 'gatekeeper').eq('is_active', true).in('club_id', activeClubIds).then(r => dataOf(r, 'Gatekeepers')),
        supabase.from('profiles').select('id, created_at').eq('role', 'champion').eq('is_active', true).in('club_id', activeClubIds).then(r => dataOf(r, 'Champions')),
      ])
    : [[], []]

  return dashboardKpis({
    today: todayDateString(),
    clubs: clubs ?? [],
    gatekeeperIds: (gatekeepers ?? []).map(g => g.id),
    champions: (champions ?? []).map(c => ({ id: c.id, createdMonth: isoToOrgDateTime(c.created_at).date.slice(0, 7) })),
    certsByHolder: certs.byHolder,
  })
}
