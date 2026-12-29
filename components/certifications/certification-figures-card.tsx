// Dashboard certification figures (Story 10.12 Sc03): per certification type,
// how many are valid, expiring in 90 days and expired, and how many hold it;
// plus how many people have no certifications. Super Admins see active
// Champions and Gatekeepers in active clubs (the people the dashboards
// count); a Champion sees their club's active Gatekeepers and Champions.
// Shown by the Super Admin dashboard (components/dashboard/cert-types-card.tsx)
// and the Champion dashboard (components/champion-dashboard/certifications-card.tsx).
//
// A Champion's own access rules only show them themselves and their club's
// Gatekeepers, not the club's other Champions. So for a Champion's own club the
// people and their certificates are read on the server, limited to that one
// club (checked against the signed-in user), and only counts are shown. This
// keeps the figures the same as club_certified_people() on the mobile app
// (sheet rows 59/78).
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { byHolder, certificationFigures, certifiedFigures, certifiedThisMonth, CURRENT_CERT_COLUMNS, type CurrentCert } from '@/lib/cert-summary'
import { todayDateString } from '@/lib/org-date'
import { fetchAllRows, inBatches } from '@/lib/fetch-all-rows'
import { dataOf } from '@/lib/load-error'

export type CertFiguresScope = { kind: 'all' } | { kind: 'club'; clubId: string }

export type CertificationFigures = NonNullable<Awaited<ReturnType<typeof loadCertificationFigures>>>

/** The figures both dashboards show, or null when the signed-in user may not
 *  see this club's figures. A failed read throws (HMM-631), so it is never
 *  shown as no one being certified. */
export async function loadCertificationFigures(scope: CertFiguresScope) {
  const supabase = await createClient()
  let people: string[]
  let clubCerts: Map<string, CurrentCert[]> | null = null
  if (scope.kind === 'club') {
    // Only the signed-in user's own club (or any club for a Super Admin).
    const { data: { user } } = await supabase.auth.getUser()
    const me = user ? dataOf(await supabase.from('profiles').select('role, club_id').eq('id', user.id).single(), 'profile') : null
    if (!me || (me.role !== 'super_admin' && me.club_id !== scope.clubId)) return null
    const admin = createAdminClient()
    // Read in batches so nobody past 1,000 is left out (HMM-442).
    people = (await fetchAllRows<{ id: string }>((from, to) =>
      admin.from('profiles').select('id').in('role', ['champion', 'gatekeeper']).eq('club_id', scope.clubId).eq('is_active', true)
        .order('id').range(from, to))).map(p => p.id)
    const certRows = await Promise.all(inBatches(people).map(ids => fetchAllRows<CurrentCert>((from, to) =>
      admin.from('certificate_statuses').select(CURRENT_CERT_COLUMNS).eq('is_current', true).is('removed_at', null).in('holder_id', ids)
        .order('id').range(from, to) as unknown as PromiseLike<{ data: CurrentCert[] | null; error: { message: string } | null }>)))
    clubCerts = byHolder(certRows.flat())
  } else {
    const clubs = dataOf(await supabase.from('clubs').select('id').eq('is_active', true), 'clubs')
    const clubIds = (clubs ?? []).map(c => c.id)
    people = clubIds.length
      ? (await fetchAllRows<{ id: string }>((from, to) =>
        supabase.from('profiles').select('id').in('role', ['champion', 'gatekeeper']).eq('is_active', true).in('club_id', clubIds)
          .order('id').range(from, to))).map(p => p.id)
      : []
  }
  const loaded = await loadCertSummary(supabase)
  const summary = clubCerts ? { ...loaded, byHolder: clubCerts } : loaded
  const rows = [...summary.byHolder.values()].flat()
  const { perType, withoutCertifications } = certificationFigures(rows, people)
  // Sheet rows 59/78: people with at least one current (valid or expiring soon)
  // certificate, any type — the same figure as the mobile Home tile. Of those,
  // expiringSoon have only certificates that are expiring soon (Champion
  // dashboard "Certification health").
  const { certified, expiringSoon } = certifiedFigures(summary.byHolder, people)
  const newThisMonth = certifiedThisMonth(summary.byHolder, people, `${todayDateString().slice(0, 7)}-01`)
  const typeName = new Map(summary.types.map(t => [t.id, t]))
  // byHolder: each person's current certificates, for the list behind a number (HMM-127).
  return { people, perType, withoutCertifications, certified, expiringSoon, newThisMonth, typeName, byHolder: summary.byHolder }
}
