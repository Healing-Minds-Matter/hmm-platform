// Dashboard certification figures (Story 10.12 Sc03): per certification type,
// how many are valid, expiring in 90 days and expired, and how many hold it;
// plus how many people have no certifications. Super Admins see active
// Champions and Gatekeepers in active clubs (the people the dashboards
// count); a Champion sees their club's active Gatekeepers and Champions.
//
// A Champion's own access rules only show them themselves and their club's
// Gatekeepers, not the club's other Champions. So for a Champion's own club the
// people and their certificates are read on the server, limited to that one
// club (checked against the signed-in user), and only counts are shown. This
// keeps the figures the same as club_certified_people() on the mobile app
// (sheet rows 59/78).
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadCertSummary } from '@/lib/cert-summary.server'
import { byHolder, certificationFigures, certifiedFigures, certifiedThisMonth, CURRENT_CERT_COLUMNS, type CurrentCert } from '@/lib/cert-summary'
import { todayDateString } from '@/lib/org-date'
import { fetchAllRows, inBatches } from '@/lib/fetch-all-rows'
import { ScrollTable } from '@/components/scroll-table'

export type CertFiguresScope = { kind: 'all' } | { kind: 'club'; clubId: string }

/** The figures shown by this card (and by the redesigned Super Admin dashboard's
 *  table), or null when the signed-in user may not see this club's figures. */
export async function loadCertificationFigures(scope: CertFiguresScope) {
  const supabase = await createClient()
  let people: string[]
  let clubCerts: Map<string, CurrentCert[]> | null = null
  if (scope.kind === 'club') {
    // Only the signed-in user's own club (or any club for a Super Admin).
    const { data: { user } } = await supabase.auth.getUser()
    const { data: me } = user ? await supabase.from('profiles').select('role, club_id').eq('id', user.id).single() : { data: null }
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
    const { data: clubs } = await supabase.from('clubs').select('id').eq('is_active', true)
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
  // certificate, any type — the same figure as the mobile Home tile.
  const { certified } = certifiedFigures(summary.byHolder, people)
  const newThisMonth = certifiedThisMonth(summary.byHolder, people, `${todayDateString().slice(0, 7)}-01`)
  const typeName = new Map(summary.types.map(t => [t.id, t]))
  return { people, perType, withoutCertifications, certified, newThisMonth, typeName }
}

export async function CertificationFiguresCard({ scope }: { scope: CertFiguresScope }) {
  const figures = await loadCertificationFigures(scope)
  if (!figures) return null
  const { people, perType, withoutCertifications, certified, newThisMonth, typeName } = figures
  // A Champion's numbers open their Gatekeepers list with the same filter.
  const link = (typeId: string | null, status?: string) => scope.kind === 'club'
    ? `/champion/gatekeepers?${new URLSearchParams({ cert: typeId ?? 'none', ...(status ? { cstatus: status } : {}) })}`
    : null
  const cell = (n: number, typeId: string, status?: string, tone = 'text-[#0F172A]') => {
    const href = link(typeId, status)
    const text = <span className={`tabular-nums ${n ? tone : 'text-[#94A3B8]'}`}>{n}</span>
    return href && n ? <Link href={href} className="hover:underline">{text}</Link> : text
  }
  const noneHref = link(null)

  return (
    <section className="rounded-2xl bg-white p-6 max-sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-[family-name:var(--font-jakarta)] text-base font-bold text-[#0F172A]">Certifications</h2>
          <p className="mt-1 text-[11px] text-[#64748B]">
            {scope.kind === 'club' ? 'Your club’s active Gatekeepers and Champions, by certification' : 'Active Champions and Gatekeepers in active clubs, by certification'}
          </p>
        </div>
        <p className="text-[13px] text-[#475569]">
          People with a current certification:{' '}
          <span className="font-semibold text-[#0F172A]">{certified}</span>
          <span className="text-[#94A3B8]"> of {people.length}</span>
          {newThisMonth > 0 && <span className="text-[#0D8275]"> (+{newThisMonth} this month)</span>}
          <span aria-hidden className="mx-2 text-[#CBD5E1]">·</span>
          No certifications:{' '}
          {noneHref && withoutCertifications
            ? <Link href={noneHref} className="font-semibold text-[#0F172A] hover:underline">{withoutCertifications}</Link>
            : <span className="font-semibold text-[#0F172A]">{withoutCertifications}</span>}
          <span className="text-[#94A3B8]"> of {people.length}</span>
        </p>
      </div>
      {perType.length === 0 ? (
        <p className="mt-4 text-sm text-[#64748B]">No one {scope.kind === 'club' ? 'in your club ' : ''}holds a certification yet.</p>
      ) : (
        <ScrollTable label="Certification figures" minWidth={520} className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-[0.55px] text-[#64748B]">
                <th className="py-2 pr-4">Certification</th>
                <th className="py-2 pr-4 text-right">Valid</th>
                <th className="py-2 pr-4 text-right">Expiring soon</th>
                <th className="py-2 pr-4 text-right">Expired</th>
                <th className="py-2 text-right">Holders</th>
              </tr>
            </thead>
            <tbody>
              {perType.map(f => (
                <tr key={f.typeId} className="border-b border-[#F1F5F9] last:border-0">
                  <td className="py-2.5 pr-4 font-semibold text-[#0F172A]">{typeName.get(f.typeId)?.name ?? 'Unknown type'}</td>
                  <td className="py-2.5 pr-4 text-right">{cell(f.valid, f.typeId, 'valid', 'text-[#0D8275]')}</td>
                  <td className="py-2.5 pr-4 text-right">{cell(f.expiringSoon, f.typeId, 'expiring_soon', 'text-[#B45309]')}</td>
                  <td className="py-2.5 pr-4 text-right">{cell(f.expired, f.typeId, 'expired', 'text-[#DC2626]')}</td>
                  <td className="py-2.5 text-right">{cell(f.holders, f.typeId)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      )}
    </section>
  )
}
