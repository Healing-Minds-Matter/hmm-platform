import { redirect } from 'next/navigation'
import { loginPath } from '@/lib/login-redirect.server'
import { createClient } from '@/lib/supabase/server'
import { getChampionDashboardData } from '@/actions/champion-dashboard'
import { loadCertificationFigures } from '@/components/certifications/certification-figures-card'
import { loadTypeValidity } from '@/lib/champion/dashboard.server'
import { certificationHealth } from '@/lib/champion/dashboard'
import { DashboardHeader } from '@/components/champion-dashboard/dashboard-ui'
import { KpiCards } from '@/components/champion-dashboard/kpi-cards'
import { CertificationsCard } from '@/components/champion-dashboard/certifications-card'
import { GatekeepersOverview } from '@/components/champion-dashboard/gatekeepers-overview'
import { MonthlyTrendWidget } from '@/components/champion-dashboard/monthly-trend-widget'
import { OnboardingStatusWidget } from '@/components/champion-dashboard/onboarding-status-widget'
import { ClubEventsSummary } from '@/components/champion-dashboard/club-events-summary'
import { LoadErrorCard } from '@/components/load-error'
import { tryLoad } from '@/lib/load-error'
import { DASHBOARD_TEXT } from '@/lib/champion/text'

export const metadata = { title: 'Dashboard — HMM Champion' }

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function ChampionDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginPath())

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'champion') redirect('/super-admin')

  const data = await getChampionDashboardData()
  // Certification figures per type (Story 10.12 Sc03), for the "Certification
  // health" card and the Certifications table; no type is shown separately.
  // null when they couldn't be read: both cards say so (HMM-631).
  const certs = data.clubId
    ? await tryLoad(async () => {
        const figures = await loadCertificationFigures({ kind: 'club', clubId: data.clubId })
        if (!figures) throw new Error('Certification figures not available')
        return { figures, validity: await loadTypeValidity(figures.perType.map(f => f.typeId)) }
      })
    : null
  const health = certs && certificationHealth({
    total: certs.figures.people.length,
    certified: certs.figures.certified,
    expiringSoon: certs.figures.expiringSoon,
    withoutCertifications: certs.figures.withoutCertifications,
  })

  return (
    // data-hmm-page: redesigned page, so the portal background shows through
    // (globals.css .hmm-main).
    <div data-hmm-page className="mx-auto flex w-full max-w-[1760px] text-[14px] leading-normal text-hmm-ink flex-col gap-5 px-7 pb-12 pt-7 max-[641px]:px-4">
      <DashboardHeader clubName={data.clubName} name={profile.full_name} />

      <KpiCards
        active={data.activeGatekeepers}
        inactive={data.inactiveGatekeepers}
        newThisMonth={data.newGatekeepersThisMonth}
        months={data.monthlyTrend}
        health={health}
      />

      {certs
        ? <CertificationsCard figures={certs.figures} validity={certs.validity} />
        : data.clubId && <LoadErrorCard title={DASHBOARD_TEXT.certifications.title} sub={DASHBOARD_TEXT.certifications.sub} className="mb-4" delay={300} />}

      {/* Three across; two on tablets with the last one full width; one on phones. */}
      <section className="grid grid-cols-1 gap-4 min-[641px]:grid-cols-2 min-[1181px]:grid-cols-3 min-[641px]:max-[1181px]:[&>:last-child]:col-span-2">
        <GatekeepersOverview active={data.activeGatekeepers} inactive={data.inactiveGatekeepers} />
        <MonthlyTrendWidget data={data.monthlyTrend} />
        <OnboardingStatusWidget data={data.notYetLoggedIn} />
      </section>

      <ClubEventsSummary upcoming={data.upcomingEvents} completed={data.recentlyCompleted} />
    </div>
  )
}
