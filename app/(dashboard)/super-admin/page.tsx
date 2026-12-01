import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { getDashboardData } from '@/actions/dashboard'
import { BarChartWidget } from '@/components/dashboard/bar-chart-widget'
import { StackedBarWidget } from '@/components/dashboard/stacked-bar-widget'
import { OnboardingWidget } from '@/components/dashboard/onboarding-widget'
import { EventsWidget } from '@/components/dashboard/events-widget'
import { CertTypesCard } from '@/components/dashboard/cert-types-card'
import { ExpiringCard } from '@/components/dashboard/expiring-card'
import { KpiCards, OverviewHeader } from '@/components/dashboard/overview-kpis'
import { loadDashboardKpis } from '@/lib/dashboard-kpis.server'
import { ActivityMapCard } from '@/components/dashboard/activity-map/activity-map-card'

export const metadata = { title: 'Dashboard — HMM Super Admin' }

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function SuperAdminDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'super_admin') redirect('/champion')

  const [data, kpis] = await Promise.all([getDashboardData(), loadDashboardKpis(supabase)])

  return (
    // data-hmm-page: redesigned page, so the portal background shows through
    // (globals.css .hmm-main).
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">

      <OverviewHeader activeClubs={kpis.clubs.active} />
      <KpiCards kpis={kpis} />

      {/* ── Gatekeeper activity across Sri Lanka: clubs by district ── */}
      <ActivityMapCard />

      {/* ── Gatekeepers by club (Story 2.1 #1 and #4). The design has no room
          for them beside the map, so they sit below it. ── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <BarChartWidget data={data.activeGatekeepersPerClub} />
        <StackedBarWidget data={data.gatekeeperStatusPerClub} />
      </div>

      {/* ── Certifications by type (Story 10.12 Sc03) ── */}
      <CertTypesCard />

      {/* ── Bottom row: expiring certificates, upcoming events (Story 2.1 #5),
          onboarding by club (Story 2.1 #3). Two across on tablets, the last
          one full width. ── */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3 [&>:last-child]:md:col-span-2 [&>:last-child]:xl:col-span-1">
        <ExpiringCard />
        <EventsWidget initialData={data.upcomingEvents} />
        <OnboardingWidget initialData={data.onboardingProgress} initialMomChangePct={data.onboardingMomChangePct} />
      </div>

    </div>
  )
}
