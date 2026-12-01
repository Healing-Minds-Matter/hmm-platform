import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { getDashboardData } from '@/actions/dashboard'
import { BarChartWidget } from '@/components/dashboard/bar-chart-widget'
import { StackedBarWidget } from '@/components/dashboard/stacked-bar-widget'
import { OnboardingWidget } from '@/components/dashboard/onboarding-widget'
import { EventsWidget } from '@/components/dashboard/events-widget'
import { CertificationFiguresCard } from '@/components/certifications/certification-figures-card'
import { KpiCards, OverviewHeader } from '@/components/dashboard/overview-kpis'
import { loadDashboardKpis } from '@/lib/dashboard-kpis.server'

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
    // (globals.css .hmm-main). Sections below the figures are restyled next.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">

      <OverviewHeader activeClubs={kpis.clubs.active} />
      <KpiCards kpis={kpis} />

      {/* ── Gatekeepers by club (Story 2.1 #1 and #4), where the design has its map:
          clubs have no saved district or map position yet. ── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <BarChartWidget data={data.activeGatekeepersPerClub} />
        <StackedBarWidget data={data.gatekeeperStatusPerClub} />
      </div>

      {/* ── Not redesigned yet: certifications by type (D3), events and onboarding (D4) ── */}
      <CertificationFiguresCard scope={{ kind: 'all' }} />
      <EventsWidget initialData={data.upcomingEvents} />
      <OnboardingWidget initialData={data.onboardingProgress} initialMomChangePct={data.onboardingMomChangePct} />

    </div>
  )
}
