// Super Admin dashboard: certifications by type (Story 10.12 Sc03), portal
// redesign look (Nov 2026). Same figures as the Champion dashboard
// (loadCertificationFigures in components/certifications/certification-figures-card.tsx).

import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { loadCertificationFigures } from '@/components/certifications/certification-figures-card'
import { validityLabel, type ValidityUnit } from '@/lib/certification-types'
import { ScrollTable } from '@/components/scroll-table'
import { certPeopleHref, type CertPeopleFilter } from '@/lib/cert-people'
import { dataOf, tryLoad } from '@/lib/load-error'
import { LoadErrorCard } from '@/components/load-error'

async function loadCard() {
  const figures = await loadCertificationFigures({ kind: 'all' })
  if (!figures) throw new Error('Certification figures not available')
  // How long each type's certificates last, for the line under its name.
  const supabase = await createClient()
  const validity = figures.perType.length
    ? dataOf(await supabase.from('certification_type_statuses').select('id, validity_value, validity_unit').in('id', figures.perType.map(f => f.typeId)), 'validity')
    : []
  const validityById = new Map((validity ?? []).map(v => [v.id, validityLabel({ validity_value: v.validity_value, validity_unit: v.validity_unit as ValidityUnit | null })]))
  return { figures, validityById }
}

export async function CertTypesCard() {
  const loaded = await tryLoad(loadCard)
  // HMM-631: a failed read is not shown as "No one holds a certification yet".
  if (!loaded) return <LoadErrorCard title="Certifications by type" sub="Active Champions and Gatekeepers in active clubs" delay={420} />
  const { figures, validityById } = loaded
  const { people: everyone, perType, withoutCertifications, certified, newThisMonth, typeName } = figures

  const th = 'whitespace-nowrap border-b border-hmm-line px-3.5 pb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
  const td = 'border-b border-hmm-line px-3.5 py-3 text-right tabular-nums'
  // HMM-127 (Sc02): every number opens the list of people behind it.
  const LINK = 'rounded hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'
  const people = (v: number, f: CertPeopleFilter, label: string, className: string) => (
    <Link href={certPeopleHref(f)} className={`${LINK} ${className}`} aria-label={`${v.toLocaleString()} ${label}: view the people`}>{v.toLocaleString()}</Link>
  )
  const n = (v: number, tone: string, f: CertPeopleFilter, label: string) =>
    v ? people(v, f, label, `font-medium ${tone}`) : <span className="text-hmm-muted">—</span>

  return (
    <article className="hmm-card hmm-rise flex min-w-0 flex-col px-[22px] py-5 max-sm:p-[18px]" style={{ '--d': '420ms' } as React.CSSProperties}>
      <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-[1_1_160px]">
          <h2 className="font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">Certifications by type</h2>
          <p className="mt-0.5 text-[12.5px] text-hmm-muted">Active Champions and Gatekeepers in active clubs</p>
        </div>
        <Link
          href="/super-admin/certifications"
          className="flex-none rounded text-[12.5px] font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
        >
          Manage types →
        </Link>
      </div>

      {perType.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-hmm-muted">No one holds a certification yet.</p>
      ) : (
        <ScrollTable label="Certifications by type" minWidth={560} className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[13.5px] text-hmm-ink">
            <thead>
              <tr>
                <th scope="col" className={`${th} pl-1 text-left`}>Certification</th>
                <th scope="col" className={`${th} hidden w-[30%] text-left lg:table-cell`}><span className="sr-only">Status mix</span></th>
                <th scope="col" className={`${th} text-right`}>Valid</th>
                <th scope="col" className={`${th} text-right`}>Expiring soon</th>
                <th scope="col" className={`${th} text-right`}>Expired</th>
                <th scope="col" className={`${th} pr-1 text-right`}>Holders</th>
              </tr>
            </thead>
            <tbody>
              {perType.map(f => {
                const type = typeName.get(f.typeId)
                const pc = (v: number) => (f.holders ? `${(v / f.holders) * 100}%` : '0%')
                return (
                  <tr key={f.typeId} className="[&:last-child>*]:border-b-0">
                    <th scope="row" className="border-b border-hmm-line py-3 pl-1 pr-3.5 text-left font-normal">
                      <b className="block font-semibold">{type?.name ?? 'Unknown type'}</b>
                      <small className="text-[12px] text-hmm-muted">
                        {[type?.code, validityById.get(f.typeId)].filter(Boolean).join(' · ')}
                      </small>
                    </th>
                    <td className="hidden border-b border-hmm-line px-3.5 py-3 lg:table-cell">
                      <div
                        role="img"
                        aria-label={`${f.valid} valid, ${f.expiringSoon} expiring soon, ${f.expired} expired`}
                        className="flex h-2 min-w-[120px] gap-0.5 overflow-hidden rounded-full bg-hmm-chart-track"
                      >
                        <span className="h-full bg-hmm-chart-ok" style={{ width: pc(f.valid) }} />
                        {f.expiringSoon > 0 && <span className="h-full bg-hmm-amber" style={{ width: pc(f.expiringSoon) }} />}
                        {f.expired > 0 && <span className="h-full bg-hmm-chart-err" style={{ width: pc(f.expired) }} />}
                      </div>
                    </td>
                    <td className={td}>{n(f.valid, 'text-hmm-ink', { kind: 'type', type: f.typeId, status: 'valid' }, `${type?.name ?? ''} valid`)}</td>
                    <td className={td}>{n(f.expiringSoon, 'text-hmm-warn', { kind: 'type', type: f.typeId, status: 'expiring_soon' }, `${type?.name ?? ''} expiring soon`)}</td>
                    <td className={td}>{n(f.expired, 'text-hmm-err', { kind: 'type', type: f.typeId, status: 'expired' }, `${type?.name ?? ''} expired`)}</td>
                    <td className={`${td} pr-1 font-bold`}>{people(f.holders, { kind: 'type', type: f.typeId, status: '' }, `${type?.name ?? ''} holders`, 'text-hmm-ink')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ScrollTable>
      )}

      {/* Sheet rows 59/78: the same figure as the mobile Home tile, and Story
          10.12 Sc03's count of people with no certifications. */}
      <p className="mt-4 border-t border-hmm-line pt-3 text-[12.5px] text-hmm-muted">
        {certified
          ? people(certified, { kind: 'current' }, 'people hold a current certification', 'font-semibold text-hmm-ink')
          : <span className="font-semibold text-hmm-ink">0</span>} of {everyone.length.toLocaleString()} people hold a current certification
        {newThisMonth > 0 && <span className="font-semibold text-hmm-ok"> (▲ {newThisMonth} this month)</span>}
        <span aria-hidden="true"> · </span>
        {withoutCertifications
          ? people(withoutCertifications, { kind: 'none' }, 'people have no certifications', 'font-semibold text-hmm-ink')
          : <span className="font-semibold text-hmm-ink">0</span>} have none
      </p>
    </article>
  )
}
