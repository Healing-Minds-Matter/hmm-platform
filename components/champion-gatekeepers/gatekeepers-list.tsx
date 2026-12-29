import Link from 'next/link'
import type { ReactNode } from 'react'
import { PendingArea, PendingLink, PendingNavProvider } from '@/components/hmm/pending-nav'
import { CertChips } from '@/components/certifications/cert-chips'
import type { CurrentCert } from '@/lib/cert-summary'
import type { BulkPerson } from '@/components/certifications/bulk-award-button'
import type { AwardableType } from '@/lib/certifications.server'
import type { CertSummary } from '@/lib/cert-summary.server'
import type { GatekeeperPermissions } from '@/lib/champion/permissions.server'
import { pageNumbers } from '@/lib/club-list'
import {
  CHAMPION_GATEKEEPERS_PATH, CHAMPION_STATUS_TONE, championGatekeeperChips, championGatekeepersHref,
  hasChampionGatekeeperFilters, initials, type ChampionGatekeeperParams,
} from '@/lib/champion/gatekeepers'
import { fill, GATEKEEPERS_TEXT as T } from '@/lib/champion/text'
import { PERSON_CERT_STATUS_LABEL } from '@/app/(dashboard)/super-admin/gatekeepers/gatekeeper-status'
import { GatekeeperToolbar } from './gatekeeper-toolbar'
import { NO_CERT_VIEW_MESSAGE } from '@/lib/cert-view'
import { AddToSeveralButton } from './add-to-several'
import {
  GatekeeperQuickViewLink, GatekeeperQuickViewProvider, GatekeeperQuickViewRow, Pill, type QuickViewGatekeeper,
} from './gatekeeper-quick-view'

// Champion Gatekeepers list (redesign step 4; design: the prototype's
// Gatekeepers page). page.tsx reads the rows and figures exactly as before and
// passes them here; this only lays them out. A row, name or eye button opens
// the quick view (gatekeeper-quick-view.tsx). Edit, Reactivate, Renew, Add
// Gatekeeper (with its CSV upload) and "Add certification to several" are
// shown and reached as before, except that Add, Edit and Reactivate are left out
// when the Champion's permission for them is switched off (HMM-551).

export type ChampionListRow = QuickViewGatekeeper & { isSelf: boolean }

const Icon = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)
const EYE = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
const PEN = <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>
const REACTIVATE = <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>
const PLUS = <path d="M12 5v14M5 12h14" />
const SHIELD = <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>
const INFO = <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>
const PEOPLE = <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>

const FOCUS = 'focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-hmm-focus'
const SECONDARY_BTN = `inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-4 text-[13.5px] font-semibold text-hmm-ink transition-colors hover:bg-hmm-subtle ${FOCUS} focus-visible:outline-offset-2`
const PRIMARY_BTN = `inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-hmm-amber px-4 text-[13.5px] font-semibold text-hmm-on-amber shadow-[0_6px_18px_-8px_rgba(244,172,30,.8)] transition-colors hover:bg-hmm-amber-hover ${FOCUS} focus-visible:outline-offset-2`
const ICON_BTN = `grid h-8 w-8 place-items-center rounded-lg text-hmm-ink-2 transition-colors hover:bg-hmm-subtle hover:text-hmm-ink ${FOCUS}`

// Table cells. The table sits 20px in from the card's edges, the outer cells
// keep 4px; the header line still runs edge to edge. Phones (≤760px): each row
// is a card: name and actions on top, then contact, certifications and status.
const TH = 'whitespace-nowrap border-b border-hmm-line py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'
const TD = 'border-b border-hmm-line py-3 align-middle max-[761px]:block max-[761px]:border-0 max-[761px]:p-0'
const ROW = [
  'transition-colors [&:last-child>*]:border-b-0',
  'min-[762px]:[&:hover>*]:bg-hmm-hover min-[762px]:[&:hover>*:first-child]:rounded-l-[10px] min-[762px]:[&:hover>*:last-child]:rounded-r-[10px]',
  'max-[761px]:grid max-[761px]:grid-cols-[minmax(0,1fr)_auto] max-[761px]:gap-x-2.5 max-[761px]:gap-y-1.5 max-[761px]:border-b max-[761px]:border-hmm-line max-[761px]:py-3.5 max-[761px]:last:border-b-0',
  // Phones: every cell spans the card, except the name (left) and the actions (right) on the first line.
  'max-[761px]:[&>*]:col-span-full max-[761px]:[&>th]:col-span-1 max-[761px]:[&>td:last-child]:col-span-1 max-[761px]:[&>td:last-child]:col-start-2 max-[761px]:[&>td:last-child]:row-start-1',
].join(' ')

export function GatekeepersList({
  rows, shared, params, page, selfListed, ownNote = false, clubName, summaryTypes, mayRenew, mayViewCerts = true, may, bulk, today,
}: {
  rows: ChampionListRow[]
  /** `gatekeeper=<id>` from a shared link, when that Gatekeeper isn't on this page. */
  shared: QuickViewGatekeeper | null
  params: ChampionGatekeeperParams
  page: { page: number; total: number; totalPages: number; showingFrom: number; showingTo: number }
  /** The Champion's own row is in the list (the count then says "people"). */
  selfListed: boolean
  /** Filtered by certification and the Champion matches: say the dashboard figure counts them. */
  ownNote?: boolean
  clubName: string
  summaryTypes: CertSummary['types']
  mayRenew: boolean
  /**
   * HMM-634: off without "View certification journeys". The certificates and
   * status columns and filters are left out and the list says why, instead of
   * showing everyone as uncertified.
   */
  mayViewCerts?: boolean
  /** What this Champion may do; the server checks it again. */
  may: GatekeeperPermissions
  /** "Add certification to several", when there is a certification to add. */
  bulk: { people: BulkPerson[]; types: AwardableType[]; certs: Map<string, CurrentCert[]>; certTypes: { id: string; name: string; code: string; status: string }[] } | null
  today: string
}) {
  const chips = championGatekeeperChips(params, summaryTypes)
  const filtered = hasChampionGatekeeperFilters(params)
  const clearHref = CHAMPION_GATEKEEPERS_PATH
  const typeMap = new Map(summaryTypes.map(t => [t.id, t]))
  const gatekeepers = rows.filter(r => !r.isSelf)

  return (
    // data-hmm-page: redesigned page, so the portal background shows through.
    <div data-hmm-page className="mx-auto flex w-full max-w-[1760px] flex-col gap-5 px-7 pb-12 pt-7 text-[14px] leading-normal text-hmm-ink max-[641px]:px-4">
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <p className="text-[12.5px] text-hmm-muted">{T.eyebrow}</p>
          <h1 className="mt-1 font-[family-name:var(--font-inter)]! text-[30px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink max-[641px]:text-[26px]">{T.title}</h1>
          <p className="mt-1 max-w-[64ch] text-[13.5px] text-hmm-ink-2">{T.intro}</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2.5 max-[641px]:ml-0 max-[641px]:w-full max-[641px]:[&>*]:flex-1">
          {bulk && (
            <AddToSeveralButton
              types={bulk.types}
              today={today}
              people={bulk.people}
              certs={bulk.certs}
              certTypes={bulk.certTypes}
              className={SECONDARY_BTN}
              label={<><Icon>{SHIELD}</Icon>{T.addToSeveral}</>}
            />
          )}
          {/* Opens Add Gatekeeper (one person, or the Bulk CSV Upload tab) as before. */}
          {(may.add || may.bulkImport) && (
            <Link href={`${CHAMPION_GATEKEEPERS_PATH}/new`} className={PRIMARY_BTN}>
              <Icon>{PLUS}</Icon>
              {T.addGatekeeper}
            </Link>
          )}
        </div>
      </section>

      <PendingNavProvider>
      <GatekeeperQuickViewProvider gatekeepers={shared ? [...gatekeepers, shared] : gatekeepers} types={summaryTypes} clubName={clubName} today={today} mayViewCerts={mayViewCerts}>
      <section className="hmm-card min-w-0 hover:transform-none!" aria-label={T.list}>
        <GatekeeperToolbar params={params} types={summaryTypes} certFilters={mayViewCerts} />

        {!mayViewCerts && (
          <p role="note" className="mx-5 mb-1 mt-3.5 flex items-start gap-2.5 rounded-xl bg-hmm-navy-soft px-3.5 py-[11px] text-[13px] max-[761px]:mx-4">
            <Icon className="mt-px h-[17px] w-[17px] flex-none text-hmm-navy">{INFO}</Icon>
            <span>{NO_CERT_VIEW_MESSAGE}</span>
          </p>
        )}
        <PendingArea label={T.updating}>

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-[18px] pt-3">
            {chips.map(c => (
              <PendingLink
                key={c.key}
                href={c.href}
                aria-label={fill(T.removeFilter, { label: c.label })}
                className={`inline-flex items-center gap-1.5 rounded-full bg-hmm-amber-tint px-2.5 py-1 text-[12.5px] font-semibold text-hmm-amber-ink ${FOCUS}`}
              >
                {c.label}<span aria-hidden="true" className="text-[14px] leading-none">×</span>
              </PendingLink>
            ))}
            <PendingLink href={clearHref} className={`rounded text-[12.5px] font-semibold text-hmm-link hover:underline ${FOCUS}`}>
              {T.clearAll}
            </PendingLink>
          </div>
        )}

        {ownNote && (
          <p className="mx-5 mb-1 mt-3.5 flex items-start gap-2.5 rounded-xl bg-hmm-navy-soft px-3.5 py-[11px] text-[13px] max-[761px]:mx-4">
            <Icon className="mt-px h-[17px] w-[17px] flex-none text-hmm-navy">{INFO}</Icon>
            <span>
              {T.ownNote}{' '}
              <Link href="/champion/profile" className={`rounded font-semibold text-hmm-link underline underline-offset-2 [overflow-wrap:anywhere] ${FOCUS}`}>{T.myProfile}</Link>
            </span>
          </p>
        )}

        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center text-hmm-muted">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-hmm-subtle text-hmm-navy"><Icon className="h-5 w-5">{PEOPLE}</Icon></div>
            <b className="text-[14px] text-hmm-ink">{filtered ? T.noMatches : T.noneYet}</b>
            {filtered && <PendingLink href={clearHref} className={`mt-3 ${SECONDARY_BTN}`}>{T.clearFilters}</PendingLink>}
          </div>
        ) : (
          <>
            {/* Fits the screen as the design does; if a very long name or email
                still can't fit, it scrolls inside this box (reachable by keyboard). */}
            <div role="region" aria-label={`${T.title} table`} tabIndex={0} className={`overflow-x-auto px-5 max-[761px]:px-4 ${FOCUS} focus-visible:outline-offset-[-2px]`}>
              <table className="w-full border-collapse text-[13.5px] text-hmm-ink max-[761px]:block">
                <thead className="max-[761px]:sr-only">
                  <tr>
                    <th scope="col" className={`${TH} relative pl-1 pr-[18px] max-[1181px]:pr-3 before:absolute before:-bottom-px before:-left-5 before:h-px before:w-5 before:bg-hmm-line`}>{T.col.gatekeeper}</th>
                    <th scope="col" className={`${TH} px-[18px] max-[1181px]:px-3`}>{T.col.contact}</th>
                    {mayViewCerts && <th scope="col" className={`${TH} px-[18px] max-[1181px]:px-3`}>{T.col.certifications}</th>}
                    {mayViewCerts && <th scope="col" className={`${TH} px-[18px] max-[1181px]:px-3`}>{T.col.status}</th>}
                    <th scope="col" className={`${TH} relative pl-[18px] max-[1181px]:pl-3 pr-1 text-right after:absolute after:-bottom-px after:-right-5 after:h-px after:w-5 after:bg-hmm-line`}><span className="sr-only">{T.col.actions}</span></th>
                  </tr>
                </thead>
                <tbody className="max-[761px]:block">
                  {rows.map(g => <Row key={g.id} g={g} typeMap={typeMap} today={today} mayRenew={mayRenew} mayViewCerts={mayViewCerts} may={may} />)}
                </tbody>
              </table>
            </div>

            <nav aria-label={T.pages} className="mx-5 flex flex-wrap items-center justify-between gap-3 border-t border-hmm-line px-1 py-3.5 text-[13px] text-hmm-ink-2 max-[761px]:mx-4 max-[761px]:justify-center">
              <span>{fill(selfListed ? T.showingPeople : T.showing, { a: page.showingFrom, b: page.showingTo, n: page.total })}</span>
              <span className="flex items-center gap-1">
                <PageLink href={page.page > 1 ? championGatekeepersHref(params, { page: page.page - 1 }) : null} label={T.previous}>‹</PageLink>
                {pageNumbers(page.page, page.totalPages).map((n, i) =>
                  n === 'gap' ? (
                    <span key={`gap${i}`} aria-hidden="true" className="px-1 text-hmm-muted">…</span>
                  ) : (
                    <PageLink key={n} href={championGatekeepersHref(params, { page: n })} current={n === page.page} label={fill(T.page, { n })}>{n}</PageLink>
                  ),
                )}
                <PageLink href={page.page < page.totalPages ? championGatekeepersHref(params, { page: page.page + 1 }) : null} label={T.next}>›</PageLink>
              </span>
            </nav>
          </>
        )}
        </PendingArea>
      </section>
      </GatekeeperQuickViewProvider>
      </PendingNavProvider>
    </div>
  )
}

function Row({ g, typeMap, today, mayRenew, mayViewCerts, may }: {
  g: ChampionListRow
  typeMap: Map<string, { code: string; name: string; status: string }>
  today: string
  mayRenew: boolean
  mayViewCerts: boolean
  may: GatekeeperPermissions
}) {
  const href = `${CHAMPION_GATEKEEPERS_PATH}/${g.id}`
  const nameCls = `rounded font-semibold hover:underline ${FOCUS} ${g.is_active ? 'text-hmm-ink' : 'text-hmm-ink-2'}`
  return (
    <GatekeeperQuickViewRow gatekeeperId={g.isSelf ? null : g.id} className={`${ROW} ${g.isSelf ? '' : 'cursor-pointer'}`}>
      <th scope="row" className={`${TD} pl-1 pr-[18px] max-[1181px]:pr-3 text-left font-medium`}>
        <span className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className={`grid h-9 w-9 flex-none place-items-center rounded-full text-[12.5px] font-bold ${g.is_active ? 'bg-hmm-navy-soft text-hmm-navy' : 'bg-hmm-none-soft text-hmm-none'}`}>
            {initials(g.full_name)}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {g.isSelf ? (
                // Sheet row 19: the Champion's own row opens their own profile.
                <Link href="/champion/profile" className={nameCls}>{g.full_name}</Link>
              ) : (
                <GatekeeperQuickViewLink gatekeeperId={g.id} className={nameCls}>{g.full_name}</GatekeeperQuickViewLink>
              )}
              {g.isSelf && <span className="whitespace-nowrap rounded-full bg-hmm-amber-tint px-2 py-px text-[11px] font-semibold text-hmm-amber-ink">{T.you}</span>}
            </span>
            {g.gatekeeper_code && <small className="font-mono text-[11.5px] font-semibold text-hmm-muted">{g.gatekeeper_code}</small>}
          </span>
        </span>
      </th>
      <td className={`${TD} px-[18px] max-[1181px]:px-3`}>
        <span className="flex min-w-0 flex-col max-[761px]:flex-row max-[761px]:flex-wrap max-[761px]:gap-x-3 max-[761px]:gap-y-1">
          <span className="font-medium [overflow-wrap:anywhere]">{g.email}</span>
          {g.phone && <small className="whitespace-nowrap text-[12px] text-hmm-muted">{g.phone}</small>}
        </span>
      </td>
      {/* Narrower screens: a chip's date may wrap inside the chip, so the actions stay in view. */}
      {mayViewCerts && (
        <td className={`${TD} px-[18px] max-[1181px]:px-3 max-[1181px]:[&_span]:whitespace-normal`}>
          <CertChips certs={g.certs} types={typeMap} today={today} renewBase={mayRenew && !g.isSelf ? href : null} theme="hmm" />
        </td>
      )}
      {mayViewCerts && (
        <td className={`${TD} px-[18px] max-[1181px]:px-3`}>
          <Pill tone={CHAMPION_STATUS_TONE[g.status]}>{PERSON_CERT_STATUS_LABEL[g.status]}</Pill>
        </td>
      )}
      <td className={`${TD} pl-[18px] max-[1181px]:pl-3 pr-1 text-right max-[761px]:self-start`}>
        <span className="inline-flex items-center justify-end gap-1">
          {g.isSelf ? (
            <Link href="/champion/profile" aria-label={T.viewMyProfile} title={T.viewMyProfile} className={ICON_BTN}><Icon>{EYE}</Icon></Link>
          ) : (
            <>
              <GatekeeperQuickViewLink gatekeeperId={g.id} label={fill(T.quickView, { name: g.full_name })} title={fill(T.quickView, { name: g.full_name })} className={ICON_BTN}>
                <Icon>{EYE}</Icon>
              </GatekeeperQuickViewLink>
              {/* Edit for active Gatekeepers, Reactivate for inactive ones, each only with its permission. */}
              {g.is_active && may.edit && (
                <Link href={`${href}/edit`} aria-label={fill(T.edit, { name: g.full_name })} title={fill(T.edit, { name: g.full_name })} className={ICON_BTN}><Icon>{PEN}</Icon></Link>
              )}
              {!g.is_active && may.deactivate && (
                <Link href={`${href}/reactivate`} aria-label={fill(T.reactivate, { name: g.full_name })} title={fill(T.reactivate, { name: g.full_name })} className={ICON_BTN}><Icon>{REACTIVATE}</Icon></Link>
              )}
            </>
          )}
        </span>
      </td>
    </GatekeeperQuickViewRow>
  )
}

function PageLink({ href, current = false, label, children }: { href: string | null; current?: boolean; label: string; children: ReactNode }) {
  const cls = 'grid h-8 min-w-8 place-items-center rounded-lg px-1 text-[13px] tabular-nums'
  if (!href) return <span aria-hidden="true" className={`${cls} text-hmm-ink opacity-35`}>{children}</span>
  if (current) return <span aria-current="page" aria-label={label} className={`${cls} bg-hmm-amber font-bold text-hmm-on-amber`}>{children}</span>
  return (
    <PendingLink href={href} aria-label={label} className={`${cls} font-medium text-hmm-ink transition-colors hover:bg-hmm-subtle ${FOCUS}`}>
      {children}
    </PendingLink>
  )
}

