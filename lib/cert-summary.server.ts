import 'server-only'
// Current certificates for lists and dashboards (Story 10.12), read with the
// signed-in user's client so RLS scopes them (Super Admins: everyone;
// Champions: their own club's Gatekeepers and themselves).

import { createClient } from '@/lib/supabase/server'
import { CURRENT_CERT_COLUMNS, byHolder, type CurrentCert } from '@/lib/cert-summary'
import { countOf, fetchAllRows, inBatches } from '@/lib/fetch-all-rows'
import { dataOf } from '@/lib/load-error'

type ServerClient = Awaited<ReturnType<typeof createClient>>

export type CertSummary = {
  byHolder: Map<string, CurrentCert[]>
  types: { id: string; name: string; code: string; status: string }[]   // types that appear, plus all active ones, by name
}

// Every current certificate, read in batches so none are cut off past 1,000
// rows (HMM-442). With `holderIds`, only those people's certificates (e.g. the
// 10 on a list page).
export async function loadCertificates(supabase: ServerClient, holderIds?: string[]): Promise<CurrentCert[]> {
  const read = (ids?: string[]) => fetchAllRows<CurrentCert>((from, to) => {
    let q = supabase.from('certificate_statuses').select(CURRENT_CERT_COLUMNS).eq('is_current', true).is('removed_at', null)
    if (ids) q = q.in('holder_id', ids)
    return q.order('id').range(from, to) as unknown as PromiseLike<{ data: CurrentCert[] | null; error: { message: string } | null }>
  })
  if (!holderIds) return read()
  if (!holderIds.length) return []
  return (await Promise.all(inBatches(holderIds).map(read))).flat()
}

export async function loadCertSummary(supabase: ServerClient, holderIds?: string[]): Promise<CertSummary> {
  // A failed read throws (HMM-631): no types would look like no certifications.
  const [certs, types] = await Promise.all([
    loadCertificates(supabase, holderIds),
    supabase.from('certification_type_statuses').select('id, name, code, status').order('name').then(r => dataOf(r, 'certification types')),
  ])
  const held = new Set(certs.map(c => c.type_id))
  if (holderIds) {
    // Only some people's certificates were read, so ask the database whether
    // anyone else still holds each retired type (there are only a few).
    const unseenRetired = (types ?? []).filter(t => t.status === 'retired' && !held.has(t.id))
    const counts = await Promise.all(unseenRetired.map(t =>
      supabase.from('certificate_statuses').select('id', { count: 'exact', head: true })
        .eq('is_current', true).is('removed_at', null).eq('type_id', t.id)))
    unseenRetired.forEach((t, i) => { if (countOf(counts[i])) held.add(t.id) })
  }
  return {
    byHolder: byHolder(certs),
    types: (types ?? []).filter(t => t.status !== 'retired' || held.has(t.id)).map(({ id, name, code, status }) => ({ id, name, code, status })),
  }
}
