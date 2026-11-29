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

      {/* ── Upcoming Events ── */}
      <EventsWidget initialData={data.upcomingEvents} />

      {/* ── Row 2: Active Gatekeepers by Club (6) · Club Onboarding Progress (6) ── */}
      <div className="grid grid-cols-12 gap-5 max-lg:grid-cols-1">
        <div className="col-span-6 max-lg:col-span-1">
          <BarChartWidget data={data.activeGatekeepersPerClub} />
        </div>
        <div className="col-span-6 max-lg:col-span-1">
          <OnboardingWidget initialData={data.onboardingProgress} initialMomChangePct={data.onboardingMomChangePct} />
        </div>
      </div>

      {/* ── Certifications by type (Story 10.12 Sc03) ── */}
      <CertificationFiguresCard scope={{ kind: 'all' }} />

      {/* ── Row 3: Gatekeeper Activity by Club (full width) ── */}
      <div className="grid grid-cols-12 gap-5 max-lg:grid-cols-1">
        <div className="col-span-12 max-lg:col-span-1">
          <StackedBarWidget data={data.gatekeeperStatusPerClub} />
        </div>
      </div>

    </div>
  )
}
