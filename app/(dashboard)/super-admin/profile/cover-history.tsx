// The Cover history tab on the Profile page (HMM-475): everyone who has had,
// has or will have the signed-in Super Admin's access. Read-only; cover is
// set up and ended on Permissions > Delegations.

import { ScrollTable } from '@/components/scroll-table'
import { EmptyState, ErrorState } from '@/components/hmm/list-states'
import { coverHistory, initialsOf, type CoverTone, type Delegation } from './profile-model'

// Same cells and pills as the Delegations table.
const TH = 'whitespace-nowrap border-b border-hmm-line px-[18px] py-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-ink-2 max-sm:px-4'
const TD = 'border-b border-hmm-line px-[18px] py-3 align-middle max-sm:px-4'
// Phones and tablets: the pinned name column takes the theme's solid background.
const PINNED = 'relative max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface! max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface! max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!'

// Light mode uses a darker green than the theme's: 4.5:1 on the soft tint (HMM-465).
const PILL: Record<CoverTone, string> = {
  ok: 'bg-hmm-ok-soft text-[#166534] [.hmm-dark_&]:text-hmm-ok',
  info: 'bg-hmm-navy-soft text-hmm-link',
  none: 'bg-hmm-subtle text-hmm-ink-2',
}

const SWAP = <><path d="M17 1l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></>

export function CoverHistory({ delegations }: { delegations: Delegation[] | null }) {
  if (delegations === null) {
    return <ErrorState title="We couldn’t load your cover history" text="Please refresh the page to try again." />
  }
  const rows = coverHistory(delegations)
  if (rows.length === 0) {
    return <EmptyState icon={SWAP} title="No cover yet" text="When you give someone your access while you’re away, it will be listed here." />
  }
  return (
    <>
      <p className="m-0 border-b border-hmm-line px-[18px] py-2.5 text-[12.5px] text-hmm-ink-2 max-sm:px-4">
        Who has covered for you, newest first. Dates are Sri Lanka time.
      </p>
      <ScrollTable label="Cover history" minWidth={500} className={`${PINNED} overflow-x-auto`}>
        <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
          <thead>
            <tr>
              {/* Narrow on phones, so a date fits beside the pinned name. */}
              <th scope="col" className={`${TH} max-sm:w-[140px]`}>Covered by</th>
              <th scope="col" className={TH}>From</th>
              <th scope="col" className={TH}>Until</th>
              <th scope="col" className={TH}>Status</th>
            </tr>
          </thead>
          <tbody className="[&>tr:last-child>*]:border-b-0">
            {rows.map(r => (
              <tr key={r.key} className="hover:bg-hmm-subtle">
                <th scope="row" className={`${TD} text-left font-normal`}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-full bg-hmm-navy-soft text-[12px] font-semibold text-hmm-link max-sm:hidden">{initialsOf(r.name)}</span>
                    <span className="flex min-w-0 flex-col">
                      <b className="break-words font-semibold text-hmm-ink">{r.name}</b>
                      {r.role && <small className="text-[12px] text-hmm-ink-2">{r.role}</small>}
                    </span>
                  </span>
                </th>
                <td className={`${TD} whitespace-nowrap tabular-nums`}>{r.from}</td>
                <td className={`${TD} whitespace-nowrap tabular-nums`}>{r.until}</td>
                <td className={TD}>
                  <span className={`inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-semibold ${PILL[r.status.tone]}`}>
                    <i aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{r.status.label}
                  </span>
                  {r.endedOn && <small className="mt-1 block whitespace-nowrap text-[12px] text-hmm-ink-2">on {r.endedOn}</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
    </>
  )
}
