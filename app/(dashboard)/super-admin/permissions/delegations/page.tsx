import { ScrollTable } from '@/components/scroll-table'
import { ListCard } from '@/components/hmm/page-header'
import { EmptyState, ErrorState } from '@/components/hmm/list-states'
import { PendingArea, PendingNavProvider } from '@/components/hmm/pending-nav'
import { createClient } from '@/lib/supabase/server'
import { formatOrgDate } from '@/lib/org-date'
import { DelegationEndButton } from './delegation-end-button'
import { TabToolbar } from '../tab-toolbar'
import { P, PINNED, Person, Pill, TD, TH } from '../perm-ui'
import { DELEGATION_STATUS, canEndDelegation, delegationStatus, filterDelegations, one, parseQuery, type DelegationRow } from '../permissions-view'

type PersonEmbed = { full_name: string; is_active?: boolean; club: { name: string } | { name: string }[] | null }

export default async function DelegationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const q = parseQuery((await searchParams).q)
  const supabase = await createClient()

  const { data: delegations, error } = await supabase
    .from('role_delegations')
    .select(`
      id, starts_at, ends_at, ended_early_at, ended_reason,
      delegator:profiles!role_delegations_delegator_id_fkey(full_name, is_active, club:clubs!profiles_club_id_fkey(name)),
      delegate:profiles!role_delegations_delegate_id_fkey(full_name, club:clubs!profiles_club_id_fkey(name))
    `)
    .order('starts_at', { ascending: false })

  const all: DelegationRow[] = (delegations ?? []).map(d => {
    const from = one(d.delegator as PersonEmbed | PersonEmbed[] | null)
    const to = one(d.delegate as PersonEmbed | PersonEmbed[] | null)
    return {
      id: d.id,
      starts_at: d.starts_at,
      ends_at: d.ends_at,
      ended_early_at: d.ended_early_at,
      ended_reason: d.ended_reason,
      delegatorActive: from?.is_active ?? true,
      delegator: { name: from?.full_name ?? null, club: one(from?.club)?.name ?? null },
      delegate: { name: to?.full_name ?? null, club: one(to?.club)?.name ?? null },
    }
  })
  const rows = filterDelegations(all, q)
  const now = new Date()

  return (
    <PendingNavProvider>
      <ListCard label="Delegations" delay={0}>
        <TabToolbar
          path="/super-admin/permissions/delegations"
          q={q}
          searchLabel="Search delegations"
          placeholder="Search by person or club"
          action={{ href: '/super-admin/permissions/delegations/new', label: 'Create delegation' }}
        />
        <p className="m-0 border-b border-hmm-line px-[18px] py-2.5 text-[12.5px] text-hmm-muted max-sm:px-4">
          A delegate keeps their own access and also borrows the delegator’s for the dates set. Dates are Sri Lanka time.
        </p>
        <PendingArea>
          {error ? (
            <ErrorState title="We couldn’t load the delegations" text="Please refresh the page to try again." />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={P.swap}
              title={q ? 'Nothing matches your search' : 'No delegations yet'}
              text={q ? 'Try a different name or club.' : 'Create one when someone needs to cover for a colleague on leave.'}
            />
          ) : (
            <ScrollTable label="Delegations" minWidth={880} className={`${PINNED} overflow-x-auto`}>
              <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
                <thead>
                  <tr>
                    <th scope="col" className={TH}>Delegator</th>
                    <th scope="col" className={TH}>Delegate</th>
                    <th scope="col" className={TH}>Starts</th>
                    <th scope="col" className={TH}>Ends</th>
                    <th scope="col" className={TH}>Status</th>
                    <th scope="col" className={`${TH} text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(d => {
                    const status = DELEGATION_STATUS[delegationStatus(d, now)]
                    return (
                      <tr key={d.id} className="hover:bg-hmm-subtle">
                        <th scope="row" className={`${TD} text-left font-normal`}><Person name={d.delegator.name ?? 'A removed user'} sub={d.delegator.club} /></th>
                        <td className={TD}><Person name={d.delegate.name ?? 'A removed user'} sub={d.delegate.club} /></td>
                        <td className={`${TD} whitespace-nowrap tabular-nums`}>{formatOrgDate(d.starts_at, { dateStyle: 'medium' })}</td>
                        <td className={`${TD} whitespace-nowrap tabular-nums`}>{formatOrgDate(d.ends_at, { dateStyle: 'medium' })}</td>
                        <td className={TD}><Pill tone={status.tone}>{status.label}</Pill></td>
                        <td className={`${TD} text-right`}>
                          {canEndDelegation(d, now) && <DelegationEndButton delegationId={d.id} delegator={d.delegator.name} delegate={d.delegate.name} />}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </ScrollTable>
          )}
        </PendingArea>
      </ListCard>
    </PendingNavProvider>
  )
}
