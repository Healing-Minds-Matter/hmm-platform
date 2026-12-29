import Link from 'next/link'
import type { CSSProperties } from 'react'
import { createClient } from '@/lib/supabase/server'
import { loadCertificationFigures } from '@/components/certifications/certification-figures-card'
import { Badge, type Tone } from '@/components/certifications/cert-ui'
import { ScrollTable } from '@/components/scroll-table'
import { inBatches } from '@/lib/fetch-all-rows'
import { formatOrgDate } from '@/lib/org-date'
import { LIST_STATUSES, listStatusOf, type CurrentCert, type ListStatus } from '@/lib/cert-summary'
import { certPeopleIds, parseCertPeopleFilter, type CertPeopleFilter } from '@/lib/cert-people'

export const metadata = { title: 'People with certifications — HMM Super Admin' }

// HMM-127 (Dashboard Sc02): the people behind a number on the dashboard's
// "Certifications by type" card. Same people and rules as the card.

type Person = { id: string; full_name: string; role: string; clubs: { name: string } | null }

const TONE: Record<ListStatus, Tone> = { valid: 'ok', expiring_soon: 'warn', expired: 'bad' }
const LINK = 'rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

function heading(f: CertPeopleFilter, typeName: string | undefined): string {
  if (f.kind === 'none') return 'People with no certifications'
  if (f.kind === 'current') return 'People with a current certification'
  const status = LIST_STATUSES.find(s => s.id === f.status)?.label
  return `${typeName ?? 'Unknown type'}: ${status ? status.toLowerCase() : 'all holders'}`
}

export default async function CertifiedPeoplePage({ searchParams }: { searchParams: Promise<{ type?: string; status?: string }> }) {
  const filter = parseCertPeopleFilter(await searchParams)
  const figures = filter ? await loadCertificationFigures({ kind: 'all' }) : null
  const ids = filter && figures ? certPeopleIds(filter, figures.people, figures.byHolder) : []
  const typeName = filter?.kind === 'type' ? figures?.typeName.get(filter.type)?.name : undefined

  const supabase = await createClient()
  const rows = (await Promise.all(inBatches(ids).map(batch =>
    supabase.from('profiles').select('id, full_name, role, clubs!profiles_club_id_fkey(name)').in('id', batch),
  ))).flatMap(r => (r.data ?? []) as unknown as Person[])
    .sort((a, b) => a.full_name.localeCompare(b.full_name))

  const certOf = (id: string): CurrentCert | undefined =>
    filter?.kind === 'type'
      ? (figures?.byHolder.get(id) ?? []).find(c => c.type_id === filter.type && (!filter.status || listStatusOf(c.status) === filter.status))
      : undefined
  const showCert = filter?.kind === 'type'
  const th = 'whitespace-nowrap border-b border-hmm-line px-3.5 pb-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
  const td = 'border-b border-hmm-line px-3.5 py-3'

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      <div>
        <Link href="/super-admin" className={`${LINK} text-[12.5px]`}>← Dashboard</Link>
        <h1 className="mt-2 font-[family-name:var(--font-inter)]! text-[22px] font-semibold! tracking-[-0.01em]! text-hmm-ink">
          {filter ? heading(filter, typeName) : 'People with certifications'}
        </h1>
        <p className="mt-1 text-[13px] text-hmm-muted">
          {filter
            ? <>{rows.length.toLocaleString()} {rows.length === 1 ? 'person' : 'people'} · active Champions and Gatekeepers in active clubs</>
            : 'Open this list from a number on the dashboard’s “Certifications by type” card.'}
        </p>
      </div>

      {filter && (
        <section className="hmm-card hmm-rise min-w-0 px-[22px] py-5 max-sm:p-[18px] hover:transform-none!" style={{ '--d': '80ms' } as CSSProperties} aria-label="People">
          {rows.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-hmm-muted">No one matches.</p>
          ) : (
            <ScrollTable label="People" minWidth={520} className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-[13.5px] text-hmm-ink">
                <thead>
                  <tr>
                    <th scope="col" className={`${th} pl-1`}>Name</th>
                    <th scope="col" className={th}>Role</th>
                    <th scope="col" className={th}>Club</th>
                    {showCert && <th scope="col" className={`${th} pr-1`}>Certificate</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(p => {
                    const cert = certOf(p.id)
                    const s = cert ? listStatusOf(cert.status) : null
                    const href = p.role === 'champion' ? `/super-admin/champions/${p.id}` : `/super-admin/gatekeepers/${p.id}`
                    return (
                      <tr key={p.id} className="[&:last-child>*]:border-b-0">
                        <th scope="row" className={`${td} pl-1 text-left font-normal`}><Link href={href} className={LINK}>{p.full_name}</Link></th>
                        <td className={td}>{p.role === 'champion' ? 'Champion' : 'Gatekeeper'}</td>
                        <td className={td}>{p.clubs?.name ?? '—'}</td>
                        {showCert && (
                          <td className={`${td} pr-1`}>
                            {s && <Badge tone={TONE[s]} theme="hmm">{LIST_STATUSES.find(x => x.id === s)?.label}</Badge>}
                            <span className="ml-2 text-[12.5px] text-hmm-muted">
                              {cert?.expires_on
                                ? `${s === 'expired' ? 'expired' : 'until'} ${formatOrgDate(cert.expires_on, { day: 'numeric', month: 'short', year: 'numeric' }, 'en-GB')}`
                                : s === 'expired' ? '' : 'no expiry'}
                            </span>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </ScrollTable>
          )}
        </section>
      )}
    </div>
  )
}
