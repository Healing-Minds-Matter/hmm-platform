import 'server-only'
import type { createClient } from '@/lib/supabase/server'
import { loadTypes, waitingReviewCount } from '@/lib/certifications.server'
import { loadCertificationFigures } from '@/components/certifications/certification-figures-card'
import type { CertificationTypeRow } from '@/lib/certification-types'

type ServerClient = Awaited<ReturnType<typeof createClient>>

/** What the Certifications header shows on every tab (portal redesign, Dec
 *  2026): the types (by status), people holding a certificate, and how many
 *  self-reported certifications are waiting for review. */
export async function loadCertHeader(supabase: ServerClient): Promise<{
  types: CertificationTypeRow[]
  byStatus: { active: number; retiring: number; retired: number }
  holding: number
  waiting: number | null
}> {
  const [types, waiting, figures] = await Promise.all([
    loadTypes(supabase),
    waitingReviewCount(supabase),
    loadCertificationFigures({ kind: 'all' }),
  ])
  return {
    types,
    byStatus: {
      active: types.filter(t => t.status === 'active').length,
      retiring: types.filter(t => t.status === 'retiring').length,
      retired: types.filter(t => t.status === 'retired').length,
    },
    // Active Champions and Gatekeepers in active clubs who hold at least one
    // current certificate, any type (the same people the dashboard counts).
    holding: figures ? figures.people.length - figures.withoutCertifications : 0,
    waiting,
  }
}
