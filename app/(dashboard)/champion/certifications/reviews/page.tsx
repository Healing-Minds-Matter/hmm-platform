import { createClient } from '@/lib/supabase/server'
import { reviewFilterFrom } from '@/lib/self-reported'
import { HmmPage, PageHeader } from '@/components/hmm/page-header'
import { ReviewQueue } from '@/components/certifications/review-queue'
import { loadChampionTypes } from '../types-data'
import { typeCounts } from '../types-figures'
import { ChampionCertKpis, ChampionCertTabBar } from '../types-parts'

export const metadata = { title: 'Certification Reviews — HMM Champion' }

// Story 10.10: self-reported certifications of the Gatekeepers in the Champion's club.
// Champion redesign 9: the redesigned header, key figures and tab bar (as on
// the Certification types page, task 8) around the shared review list, which
// is unchanged: same filters, rows, Verify / Remove boxes, permissions and
// messages. The shared list has no redesign look yet (no theme option), so it
// keeps its old look here until one is added.
export default async function ChampionReviewsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const supabase = await createClient()
  const { types, waiting, club } = await loadChampionTypes(supabase)

  return (
    <HmmPage>
      <PageHeader
        section="My club"
        title="Certifications"
        intro="Review certifications your Gatekeepers have added themselves. Verified ones still don’t count as official certificates."
      />
      <ChampionCertKpis types={types && typeCounts(types)} club={club} waiting={waiting} />
      {/* Not .hmm-card / .hmm-rise: their backdrop-filter and transform would
          trap the shared list's Verify / Remove pop-ups inside this box. */}
      <section className="min-w-0 rounded-[20px] border border-hmm-line bg-hmm-surface shadow-[var(--hmm-shadow)]" aria-label="Certification reviews">
        {/* As before, the Reviews tab stays on this page (count 0 without the review permission). */}
        <ChampionCertTabBar current="reviews" typeCount={types?.length ?? null} reviews={waiting ?? 0} />
        <div className="p-5 max-sm:p-3">
          <ReviewQueue portal="champion" filter={reviewFilterFrom(show)} />
        </div>
      </section>
    </HmmPage>
  )
}
