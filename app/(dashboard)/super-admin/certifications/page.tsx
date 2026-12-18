import type { CSSProperties } from 'react'
import { createClient } from '@/lib/supabase/server'
import { holderCounts } from '@/lib/certifications.server'
import { CertificationsHeader, CertKpis, CertTabBar } from './cert-list-parts'
import { loadCertHeader } from './cert-header-data'
import { TypesList } from './types-list'

export const metadata = { title: 'Certifications — HMM Super Admin' }

// Certifications, Types tab (portal redesign, Dec 2026).
export default async function CertificationsPage() {
  const supabase = await createClient()
  const [{ types, byStatus, holding, waiting }, holders] = await Promise.all([loadCertHeader(supabase), holderCounts(supabase)])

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
