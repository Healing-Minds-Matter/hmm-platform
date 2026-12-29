import type { CSSProperties } from 'react'
import { createClient } from '@/lib/supabase/server'
import { HmmPage, PageHeader } from '@/components/hmm/page-header'
import { loadChampionTypes } from './types-data'
import { typeCounts } from './types-figures'
import { ChampionCertKpis, ChampionCertTabBar, ChampionTypesList } from './types-parts'

export const metadata = { title: 'Certifications — HMM Champion' }

// Champions see the certification types their Gatekeepers can hold
// (Story 10.1 Sc05); only Super Admins can add or change them.
// Champion redesign 8: key figures and a Holders column, from the same club
// figures as the Champion dashboard (see types-figures.ts).
export default async function ChampionCertificationsPage() {
  const supabase = await createClient()
  const { types, waiting, club, failed } = await loadChampionTypes(supabase)

  return (
    <HmmPage>
      <PageHeader
        section="My club"
        title="Certifications"
        intro="The certification types your Gatekeepers can hold. Only Super Admins can add or change types."
      />
      <ChampionCertKpis types={types && typeCounts(types)} club={club} waiting={waiting} />
      <section className="hmm-card hmm-rise min-w-0 hover:transform-none!" style={{ '--d': '160ms' } as CSSProperties} aria-label="Certification types">
        <ChampionCertTabBar current="types" typeCount={types?.length ?? null} reviews={waiting} />
        <ChampionTypesList types={types} holders={club?.holders ?? null} failed={failed} />
      </section>
    </HmmPage>
  )
}
