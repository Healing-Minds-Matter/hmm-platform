import type { CSSProperties } from 'react'
import { createClient } from '@/lib/supabase/server'
import { holderCounts, loadTypes, waitingReviewCount } from '@/lib/certifications.server'
import { loadCertificationFigures } from '@/components/certifications/certification-figures-card'
import { CertificationsHeader, CertKpis, CertTabBar } from './cert-list-parts'
import { TypesList } from './types-list'

export const metadata = { title: 'Certifications — HMM Super Admin' }

// Certifications, Types tab (portal redesign, Dec 2026).
export default async function CertificationsPage() {
  const supabase = await createClient()
  const [types, holders, waiting, figures] = await Promise.all([
    loadTypes(supabase),
    holderCounts(supabase),
    waitingReviewCount(supabase),
    loadCertificationFigures({ kind: 'all' }),
  ])
  const byStatus = {
    active: types.filter(t => t.status === 'active').length,
    retiring: types.filter(t => t.status === 'retiring').length,
    retired: types.filter(t => t.status === 'retired').length,
  }
  // Active Champions and Gatekeepers in active clubs who hold at least one
  // current certificate, any type (the same people the dashboard counts).
  const holding = figures ? figures.people.length - figures.withoutCertifications : 0

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      <CertificationsHeader />
      <CertKpis types={byStatus} holding={holding} waiting={waiting} />
      <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '160ms' } as CSSProperties} aria-label="Certification types">
        <CertTabBar current="types" typeCount={types.length} reviews={waiting} />
        <TypesList types={types} holders={holders} />
      </section>
    </div>
  )
}
