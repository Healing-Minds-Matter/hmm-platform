import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { certCan } from '@/lib/certifications.server'
import { FILTER_STATE, SELF_REPORTED_COLUMNS, type ReviewFilter, type SelfReportedRow } from '@/lib/self-reported'

type ServerClient = Awaited<ReturnType<typeof createClient>>
type Holder = { id: string; full_name: string; role: string; clubs: { name: string } | { name: string }[] | null }

export type ReviewPerson = { name: string; role: 'Champion' | 'Gatekeeper'; club: string | null; href: string }
export type ReviewRow = Omit<SelfReportedRow, 'holder_id'> & { holder_id: string; person: ReviewPerson | null; reviewer: string | null }

/**
 * Super Admin Certifications → Reviews (Story 10.10 Sc01), portal redesign
 * Dec 2026. Same queries and rules as the shared ReviewQueue (which the
 * Champion portal keeps using): everyone's self-reported certifications that
 * RLS lets the viewer see, except their own, for one filter, plus the count
 * for each filter and the reviewer's name for "Verified by".
 */
export async function loadReviews(supabase: ServerClient, filter: ReviewFilter): Promise<{
  perms: { view: boolean; verify: boolean; reviewRemove: boolean }
  rows: ReviewRow[]
  tally: Record<ReviewFilter, number>
}> {
  const tally: Record<ReviewFilter, number> = { waiting: 0, verified: 0, removed: 0, all: 0 }
  const [view, verify, reviewRemove] = await Promise.all(
    ['certifications.review.view', 'certifications.review.verify', 'certifications.review.remove'].map(p => certCan(supabase, p)))
  if (!view) return { perms: { view, verify, reviewRemove }, rows: [], tally }

  const { data: { user } } = await supabase.auth.getUser()
  const [{ data }, { data: counts }] = await Promise.all([
    supabase.from('self_reported_certificates')
      .select(`${SELF_REPORTED_COLUMNS}, holder:profiles!self_reported_certificates_holder_id_fkey(id, full_name, role, clubs!profiles_club_id_fkey(name))`)
      .in('state', FILTER_STATE[filter]).neq('holder_id', user?.id ?? '')
      .order('created_at', { ascending: filter === 'waiting' }),
    supabase.from('self_reported_certificates').select('state').neq('holder_id', user?.id ?? '').neq('state', 'withdrawn'),
  ])
  for (const c of counts ?? []) {
    tally.all++
    if (c.state === 'unverified') tally.waiting++
    else if (c.state === 'verified') tally.verified++
    else if (c.state === 'removed') tally.removed++
  }

  const raw = (data ?? []) as (SelfReportedRow & { holder: Holder | Holder[] | null })[]
  // Reviewer names for "Verified by …".
  const reviewerIds = [...new Set(raw.map(r => r.reviewed_by).filter((v): v is string => !!v))]
  const names: Record<string, string> = {}
  if (reviewerIds.length) {
    const { data: people } = await createAdminClient().from('profiles').select('id, full_name').in('id', reviewerIds)
    for (const p of people ?? []) names[p.id] = p.full_name
  }

  const rows = raw.map(({ holder, ...r }) => {
    const h = (Array.isArray(holder) ? holder[0] : holder) as Holder | null
    const club = h ? (Array.isArray(h.clubs) ? h.clubs[0] : h.clubs)?.name ?? null : null
    return {
      ...r,
      person: h ? {
        name: h.full_name,
        role: h.role === 'champion' ? 'Champion' as const : 'Gatekeeper' as const,
        club,
        href: `/super-admin/${h.role === 'champion' ? 'champions' : 'gatekeepers'}/${h.id}`,
      } : null,
      reviewer: r.reviewed_by ? names[r.reviewed_by] ?? null : null,
    }
  })
  return { perms: { view, verify, reviewRemove }, rows, tally }
}
