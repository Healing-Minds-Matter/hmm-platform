import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loadRetirements, loadType, typeImpact } from '@/lib/certifications.server'
import { formatCertDate, programmePeriodLabel, retirementEffect } from '@/lib/certification-types'
import { formatOrgDate } from '@/lib/org-date'
import { Badge } from '@/components/certifications/cert-ui'
import { placeholderValues, sampleValues } from '@/lib/certificate-design'
import { loadDesignVersions, signedAssetUrls } from '@/lib/designs.server'
import { CertificatePreview } from '@/components/certifications/certificate-preview'
import { I, Icon, btn } from '@/components/hmm/club-page-parts'
import { typeStatus, typeValidity } from '../types-list'
import { TypeVersions } from './type-versions'

export const metadata = { title: 'Certification type — HMM Super Admin' }

const ARCHIVE = <><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" /></>
const REACTIVATE = <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>
const INFO = <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>
const IMAGE = <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>
const PLUS = <path d="M12 5v14M5 12h14" />

const BTN_SECONDARY = `${btn} border border-hmm-line-strong bg-hmm-glass-strong text-hmm-ink hover:bg-hmm-subtle`
const BTN_PRIMARY = `${btn} bg-hmm-amber text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] hover:bg-hmm-amber-hover`
const BTN_GHOST_ERR = `${btn} border border-hmm-err-soft text-hmm-err hover:bg-hmm-err-soft`

function Card({ title, sub, action, delay, children }: { title: string; sub?: string; action?: ReactNode; delay: number; children: ReactNode }) {
  return (
    <section className="hmm-card hmm-rise min-w-0 p-5 hover:transform-none!" style={{ '--d': `${delay}ms` } as CSSProperties} aria-label={title}>
      <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2.5">
        <div className="min-w-0 flex-[1_1_160px]">
          <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">{title}</h2>
          {sub && <p className="mt-0.5 text-[12.5px] text-hmm-muted">{sub}</p>}
        </div>
        {action && <div className="ml-auto flex-none">{action}</div>}
      </div>
      {children}
    </section>
  )
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="m-0 grid grid-cols-[130px_minmax(0,1fr)] gap-x-4 gap-y-3 text-[13px] max-sm:grid-cols-[110px_minmax(0,1fr)]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-hmm-muted">{k}</dt>
          <dd className="m-0 min-w-0 break-words font-medium text-hmm-ink">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded-md bg-hmm-subtle px-[7px] py-0.5 font-mono text-[12px] font-semibold text-hmm-ink">{children}</code>
)

// A certification type's page (Story 10.1 Sc06; portal redesign, Dec 2026):
// details with how its current certificates stand, its retirement only when
// one has been set (Story 10.2) with past retirements, and its digital
// certificate design with every saved version (Story 10.4).
export default async function CertificationTypePage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ design_saved?: string }>
}) {
  const { id } = await params
  const { design_saved } = await searchParams
  const supabase = await createClient()
  const type = await loadType(supabase, id)
  if (!type) notFound()

  const [impact, retirements, { count: awarded }, versions] = await Promise.all([
    typeImpact(supabase, id),
    loadRetirements(supabase, id),
    supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('type_id', id),
    loadDesignVersions(supabase, id),
  ])
  const assets = await signedAssetUrls(versions.map(v => v.design))
  const sample = sampleValues(type)
  const currentDesign = versions[0] ?? null
  const open = retirements.find(r => r.id === type.open_retirement_id) ?? null
  const past = retirements.filter(r => r.reactivated_on)
  const retired = type.status === 'retired'
  const lifetime = type.validity_value == null
  const base = `/super-admin/certifications/${id}`
  const status = typeStatus(type)
  const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`
  const s = impact.byStatus
  const segments = [
    { n: s.valid, label: 'valid', color: 'bg-hmm-chart-ok' },
    { n: s.expiringSoon, label: 'expiring soon', color: 'bg-hmm-amber' },
    { n: s.expired, label: 'expired', color: 'bg-hmm-chart-err' },
    // Only when a retirement stopped some (not one of the design's three).
    ...(s.stopped ? [{ n: s.stopped, label: 'stopped', color: 'bg-hmm-muted' }] : []),
  ]

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="flex flex-col gap-5 p-6 max-sm:p-4">
      {/* ── Header ── */}
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-hmm-muted">
            <Link href="/super-admin/certifications" className="inline-flex flex-none items-center gap-1 rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus">
              <Icon className="h-3.5 w-3.5">{I.back}</Icon>Certifications
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="truncate text-hmm-ink-2">{type.name}</span>
          </nav>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 break-words font-[family-name:var(--font-jakarta)]! text-[28px] font-extrabold! tracking-[-0.02em]! text-hmm-ink max-sm:text-[24px]">{type.name}</h1>
            <Badge tone={status.tone} theme="hmm">{status.label}</Badge>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-sm:ml-0 max-sm:w-full">
          <Link href={`${base}/edit`} className={`${BTN_SECONDARY} max-sm:flex-1`}><Icon>{I.edit}</Icon>Edit</Link>
          {retired
            ? <Link href={`${base}/reactivate`} className={`${BTN_PRIMARY} max-sm:flex-1`}><Icon>{REACTIVATE}</Icon>Reactivate type</Link>
            : !open && <Link href={`${base}/retire`} className={`${BTN_GHOST_ERR} max-sm:flex-1`}><Icon>{ARCHIVE}</Icon>Retire type</Link>}
        </div>
      </section>

      {design_saved && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-hmm-ok-soft px-4 py-2.5 text-[13px] font-medium text-hmm-ok">
          <Icon>{INFO}</Icon>Design saved as version {design_saved}. New digital certificates of {type.name} use it from now on.
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Details" delay={60}>
            <Facts rows={[
              ['Issuing body', type.issuing_body || '—'],
              ['Code', <span key="c"><Code>{type.code}</Code> <small className="text-[12px] font-normal text-hmm-muted">{(awarded ?? 0) > 0 ? 'Locked: certificates have been issued.' : 'Can still be changed.'}</small></span>],
              ['Validity', typeValidity(type)],
              ['Offered', `${programmePeriodLabel(type)}${type.offered_until ? '' : ', no end date'}`],
              ['Holders', people(impact.holders)],
              ...(type.description ? [['Description', type.description] as [string, ReactNode]] : []),
            ]} />
            <div className="mt-[18px] border-t border-hmm-line pt-4">
              <div role="img" aria-label={segments.map(x => `${x.n} ${x.label}`).join(', ')} className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-hmm-chart-track">
                {impact.holders > 0 && segments.filter(x => x.n > 0).map(x => (
                  <span key={x.label} className={x.color} style={{ width: `${(x.n / impact.holders) * 100}%` }} />
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12px] text-hmm-muted">
                {segments.map(x => (
                  <span key={x.label} className="inline-flex items-center gap-1.5"><i aria-hidden="true" className={`h-2 w-2 rounded-full ${x.color}`} />{x.n} {x.label}</span>
                ))}
              </div>
            </div>
          </Card>

          {open && (
            <Card title="Retirement" delay={120} action={<Badge tone={retired ? 'grey' : 'warn'} theme="hmm">{retired ? 'Retired' : 'Retirement scheduled'}</Badge>}>
              <Facts rows={[
                ['Retirement date', formatCertDate(open.retire_on)],
                ['Existing certificates', retirementEffect(open.option, lifetime)],
                ['People affected', String(impact.holders)],
                ['Chosen by', `${open.chosen_by_name ?? 'System'}, ${formatOrgDate(open.chosen_at, { day: 'numeric', month: 'short', year: 'numeric' })}`],
              ]} />
              <div className="mt-4"><Link href={`${base}/retire`} className={BTN_SECONDARY}>Change retirement</Link></div>
            </Card>
          )}

          {past.length > 0 && (
            <Card title="Retirement history" delay={180}>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-[13px] text-hmm-ink-2">
                {past.map(r => (
                  <li key={r.id} className="border-l-2 border-hmm-line pl-3">
                    {r.reactivated_on! < r.retire_on
                      ? <>Retirement planned for {formatCertDate(r.retire_on)} was cancelled{r.reactivated_by_name ? ` by ${r.reactivated_by_name}` : ''}.</>
                      : r.reactivated_on === r.retire_on
                      ? <>Retired and reactivated on the same day ({formatCertDate(r.retire_on)}), so the retirement was cancelled and no certificates stayed stopped{r.reactivated_by_name ? ` (${r.reactivated_by_name})` : ''}.</>
                      : <>Retired {formatCertDate(r.retire_on)} ({r.option === 'stop' ? 'certificates stopped' : 'certificates kept valid'}); offered again from {formatCertDate(r.reactivated_on)}{r.reactivated_by_name ? `, by ${r.reactivated_by_name}` : ''}.</>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Card
          title="Digital certificate design"
          sub={currentDesign ? `Current version: ${currentDesign.version}. Issued certificates keep the version they were made with.` : 'Issued certificates keep the version they were made with.'}
          delay={100}
          action={!retired && (
            <Link href={`${base}/design`} className={BTN_PRIMARY}>
              <Icon>{currentDesign ? I.edit : PLUS}</Icon>{currentDesign ? 'Edit design' : 'Create design'}
            </Link>
          )}
        >
          {retired && (
            <div className="mb-3.5 flex items-start gap-2.5 rounded-xl bg-hmm-err-soft px-3 py-2.5 text-[12.5px] text-hmm-ink">
              <Icon className="mt-px h-4 w-4 flex-none text-hmm-err">{INFO}</Icon>
              <span>Retired type: designs can’t be created or edited. Existing versions can still be viewed, and issued certificates can still be downloaded. Reactivate the type to change its design.</span>
            </div>
          )}
          {currentDesign ? (
            <>
              <div className="mb-3 grid place-items-center rounded-[14px] bg-hmm-subtle p-[18px]">
                <CertificatePreview design={currentDesign.design} values={sample} assets={assets} maxWidth={520} />
              </div>
              <TypeVersions typeId={id} typeName={type.name} versions={versions} assets={assets} sample={sample} placeholders={placeholderValues(true)} canEdit={!retired} />
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 px-4 py-9 text-center text-hmm-muted">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{IMAGE}</Icon></div>
              <b className="max-w-[360px] text-[14px] text-hmm-ink">No design yet. Without one, certificates of {type.name} can only be recorded as physical.</b>
              {!retired && <Link href={`${base}/design`} className={`${BTN_SECONDARY} mt-3`}>Create design</Link>}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
