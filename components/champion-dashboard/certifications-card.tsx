// Champion dashboard: certifications by type for the club's active Gatekeepers
// and Champions (Story 10.12 Sc03). Figures from loadCertificationFigures; each
// count opens the Gatekeepers list with the same filter, as before.

import Link from 'next/link'
import type { CertificationFigures } from '@/components/certifications/certification-figures-card'
import { DASHBOARD_TEXT, fill } from '@/lib/champion/text'
import { CARD, CardHead, Count, LINK } from './dashboard-ui'

const T = DASHBOARD_TEXT.certifications

type Status = 'valid' | 'expiring_soon' | 'expired'

/** The Gatekeepers list filtered to one type (and status), or to people with none. */
export function gatekeepersFilterHref(typeId: string | null, status?: Status): string {
  return `/champion/gatekeepers?${new URLSearchParams({ cert: typeId ?? 'none', ...(status ? { cstatus: status } : {}) })}`
}

const TH = 'whitespace-nowrap border-b border-hmm-line px-3.5 pb-2.5 text-right align-bottom text-[11px] font-semibold uppercase leading-normal tracking-[0.08em] text-hmm-muted max-[761px]:whitespace-normal max-[761px]:px-[5px] max-[761px]:text-[10px] max-[761px]:tracking-normal'
const TD = 'border-b border-hmm-line px-3.5 py-3 text-right align-middle tabular-nums max-[761px]:px-[5px] [tr:last-child>&]:border-b-0'

export function CertificationsCard({ figures, validity }: { figures: CertificationFigures; validity: Map<string, string> }) {
  const { people, perType, withoutCertifications, certified, newThisMonth, typeName } = figures
  const n = people.length.toLocaleString()

  const count = (value: number, typeId: string, type: string, column: string, status?: Status) =>
    value ? (
      <Link href={gatekeepersFilterHref(typeId, status)} aria-label={fill(T.countLink, { n: value, type, column })} className={LINK}>
        {value.toLocaleString()}
      </Link>
    ) : <Count n={0} />

  return (
    <article className={`${CARD} mb-4`} style={{ '--d': '300ms' } as React.CSSProperties}>
      <CardHead title={T.title} sub={T.sub} />
      <p className="-mt-1 mb-2.5 text-[13px] leading-normal text-hmm-ink-2">
        {fill(newThisMonth > 0 ? T.currentWithNew : T.current, { x: certified.toLocaleString(), n, m: newThisMonth.toLocaleString() })}
        {' · '}
        {withoutCertifications > 0
          ? <Link href={gatekeepersFilterHref(null)} className={`${LINK} font-semibold`}>{fill(T.none, { x: withoutCertifications.toLocaleString(), n })}</Link>
          : fill(T.none, { x: 0, n })}
      </p>

      {perType.length === 0 ? (
        <p className="m-0 text-[14px] text-hmm-muted">{T.empty}</p>
      ) : (
        // Scrolls sideways only if a very narrow screen can't fit it.
        <div role="region" aria-label={T.table} tabIndex={0} className="overflow-x-auto rounded-[2px] focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
          <table className="w-full border-collapse text-[13.5px] leading-normal text-hmm-ink">
            <thead>
              <tr>
                <th scope="col" className={`${TH} pl-1 text-left! max-[761px]:pl-1`}>{T.type}</th>
                <th scope="col" className={`${TH} w-[30%] text-left! max-[761px]:hidden`}>{T.share}</th>
                <th scope="col" className={TH}>{T.valid}</th>
                <th scope="col" className={TH}>{T.expiringSoon}</th>
                <th scope="col" className={TH}>{T.expired}</th>
                <th scope="col" className={`${TH} pr-1 max-[761px]:pr-1`}>{T.holders}</th>
              </tr>
            </thead>
            <tbody>
              {perType.map(f => {
                const type = typeName.get(f.typeId)
                const name = type?.name ?? T.unknownType
                const pc = (v: number) => `${f.holders ? (v / f.holders) * 100 : 0}%`
                return (
                  <tr key={f.typeId}>
                    <th scope="row" className={`${TD} pl-1 text-left! font-normal max-[761px]:pl-1`}>
                      <b className="block font-semibold text-hmm-ink">{name}</b>
                      <small className="text-[12px] text-hmm-muted">{[type?.code, validity.get(f.typeId)].filter(Boolean).join(' · ')}</small>
                    </th>
                    <td className={`${TD} text-left! max-[761px]:hidden`}>
                      <div aria-hidden="true" className="flex h-2 min-w-[120px] overflow-hidden rounded-full bg-hmm-chart-track [&>span+span]:ml-0.5">
                        {f.valid > 0 && <span className="h-full bg-hmm-chart-ok" style={{ width: pc(f.valid) }} />}
                        {f.expiringSoon > 0 && <span className="h-full bg-hmm-amber" style={{ width: pc(f.expiringSoon) }} />}
                        {f.expired > 0 && <span className="h-full bg-hmm-chart-err" style={{ width: pc(f.expired) }} />}
                      </div>
                    </td>
                    <td className={`${TD} font-medium`}>{count(f.valid, f.typeId, name, T.valid, 'valid')}</td>
                    <td className={`${TD} ${f.expiringSoon ? 'font-medium text-hmm-warn' : 'text-hmm-muted'}`}>{count(f.expiringSoon, f.typeId, name, T.expiringSoon, 'expiring_soon')}</td>
                    <td className={`${TD} ${f.expired ? 'font-medium text-hmm-err' : 'text-hmm-muted'}`}>{count(f.expired, f.typeId, name, T.expired, 'expired')}</td>
                    <td className={`${TD} pr-1 font-bold max-[761px]:pr-1`}>{count(f.holders, f.typeId, name, T.holders)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  )
}
