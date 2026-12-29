import type { CSSProperties } from 'react'
import { createClient } from '@/lib/supabase/server'
import { reviewFilterFrom } from '@/lib/self-reported'
import { todayDateString } from '@/lib/org-date'
import { CertificationsHeader, CertKpis, CertTabBar } from '../cert-list-parts'
import { loadCertHeader } from '../cert-header-data'
import { loadReviews } from './load-reviews'
import { ReviewsTable } from './reviews-table'

export const metadata = { title: 'Certification Reviews — HMM Super Admin' }

// Certifications, Reviews tab (Story 10.10; portal redesign, Dec 2026):
// everyone's self-reported certifications, including Champions'.
export default async function SuperAdminReviewsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const filter = reviewFilterFrom(show)
  const supabase = await createClient()
  const [{ types, byStatus, holding, waiting }, reviews] = await Promise.all([loadCertHeader(supabase), loadReviews(supabase, filter)])

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      <CertificationsHeader />
      <CertKpis types={byStatus} holding={holding} waiting={waiting} />
      <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '160ms' } as CSSProperties} aria-label="Certification reviews">
        <CertTabBar current="reviews" typeCount={types.length} reviews={waiting} />
        {reviews.perms.view
          ? <ReviewsTable filter={filter} rows={reviews.rows} tally={reviews.tally} perms={reviews.perms} today={todayDateString()} />
          : <p className="px-5 py-10 text-center text-[13.5px] text-hmm-muted">You don’t have permission to review certifications.</p>}
      </section>
    </div>
  )
}
