import Link from 'next/link'
import { formatCertDate, programmePeriodLabel, validityLabel, type CertificationTypeRow } from '@/lib/certification-types'
import { ScrollTable } from '@/components/scroll-table'
import { Badge, type Tone } from '@/components/certifications/cert-ui'
import { LinkRow } from '../clubs/[id]/link-row'
import { BASE, CERT, Icon } from './cert-list-parts'

// Certification types table, Super Admin (portal redesign, Dec 2026). The
// Champion portal keeps the shared TypesTable until it is redesigned.

const EYE = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
const PEN = <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>

// Phones/tablets: the table scrolls sideways inside the card with the name
// column pinned (ScrollTable), on the theme's own solid background.
const PINNED_THEME = [
  'relative',
  // HMM-505: scrolls inside its card on laptops too, not the whole page.
  'overflow-x-auto',
  'max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface!',
  'max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!',
].join(' ')

const th = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const td = 'border-b border-hmm-line px-[18px] py-3 align-middle'
const iconBtn = 'grid h-8 w-8 place-items-center rounded-lg text-hmm-muted transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

export function typeStatus(t: CertificationTypeRow): { label: string; tone: Tone; note: string | null } {
  if (t.status === 'retired') return { label: 'Retired', tone: 'grey', note: t.returns_on ? `Returns ${formatCertDate(t.returns_on)}` : null }
  if (t.status === 'retiring') return { label: 'Retirement scheduled', tone: 'warn', note: t.retire_on ? `Retires ${formatCertDate(t.retire_on)}` : null }
  return { label: 'Active', tone: 'ok', note: null }
}

export const typeValidity = (t: CertificationTypeRow) => (t.validity_value == null || !t.validity_unit ? 'Lifetime' : validityLabel(t))

export function TypesList({ types, holders }: { types: CertificationTypeRow[]; holders: Record<string, number> }) {
  if (types.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-hmm-muted">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{CERT}</Icon></div>
        <b className="text-[14px] text-hmm-ink">No certification types yet.</b>
      </div>
    )
  }
  return (
    <ScrollTable label="Certification types" minWidth={860} className={PINNED_THEME}>
      <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
        <thead>
          <tr>
            <th scope="col" className={th}>Name</th>
            <th scope="col" className={th}>Code</th>
            <th scope="col" className={th}>Validity</th>
            <th scope="col" className={th}>Offered</th>
            <th scope="col" className={th}>Status</th>
            <th scope="col" className={`${th} text-right`}>Holders</th>
            <th scope="col" className={`${th} text-right`}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {types.map(t => {
            const href = `${BASE}/${t.id}`
            const off = t.status === 'retired'
            const s = typeStatus(t)
            return (
              <LinkRow key={t.id} href={href} className="cursor-pointer transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0">
                <th scope="row" className={`${td} text-left font-normal`}>
                  <span className="flex min-w-[180px] max-w-[320px] items-center gap-3">
                    <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-hmm-navy-soft text-hmm-navy">
                      <Icon>{CERT}</Icon>
                    </span>
                    <span className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
                      <Link href={href} title={t.name} className={`truncate rounded font-semibold hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus ${off ? 'text-hmm-muted' : 'text-hmm-ink'}`}>
                        {t.name}
                      </Link>
                      {(t.created_from_existing || t.issuing_body) && (
                        <small className="truncate text-[12px] text-hmm-muted">
                          {t.created_from_existing ? 'Created from earlier certification records' : t.issuing_body}
                        </small>
                      )}
                    </span>
                  </span>
                </th>
                <td className={td}>
                  <code className="whitespace-nowrap rounded-md bg-hmm-subtle px-[7px] py-0.5 font-mono text-[12px] font-semibold text-hmm-ink">{t.code}</code>
                </td>
                <td className={`${td} whitespace-nowrap`}>{typeValidity(t)}</td>
                <td className={`${td} whitespace-nowrap text-hmm-muted`}>{programmePeriodLabel(t)}</td>
                <td className={td}>
                  <span className="flex flex-col items-start gap-1">
                    <Badge tone={s.tone} theme="hmm">{s.label}</Badge>
                    {s.note && <small className="whitespace-nowrap text-[12px] text-hmm-muted">{s.note}</small>}
                  </span>
                </td>
                <td className={`${td} text-right font-bold tabular-nums`}>{(holders[t.id] ?? 0).toLocaleString()}</td>
                <td className={`${td} text-right`}>
                  <span className="inline-flex items-center justify-end gap-1">
                    <Link href={href} aria-label={`View ${t.name}`} className={iconBtn}><Icon>{EYE}</Icon></Link>
                    <Link href={`${href}/edit`} aria-label={`Edit ${t.name}`} className={iconBtn}><Icon>{PEN}</Icon></Link>
                  </span>
                </td>
              </LinkRow>
            )
          })}
        </tbody>
      </table>
    </ScrollTable>
  )
}
