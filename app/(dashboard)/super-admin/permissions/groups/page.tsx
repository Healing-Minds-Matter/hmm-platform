import Link from 'next/link'
import { ScrollTable } from '@/components/scroll-table'
import { ListCard } from '@/components/hmm/page-header'
import { EmptyState, ErrorState } from '@/components/hmm/list-states'
import { PendingArea, PendingNavProvider } from '@/components/hmm/pending-nav'
import { createClient } from '@/lib/supabase/server'
import { permissionLabel } from '@/lib/permissions-catalog'
import { TabToolbar } from '../tab-toolbar'
import { Avatar, BTN_S, BTN_SM, P, PINNED, Pill, TD, TH } from '../perm-ui'
import { filterGroups, one, parseQuery, plural, type GroupRow } from '../permissions-view'

export default async function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const q = parseQuery((await searchParams).q)
  const supabase = await createClient()

  const [{ data: groups, error }, { data: catalog }] = await Promise.all([
    supabase
      .from('permission_groups')
      .select('id, name, description, is_active, group_permissions(permission), group_members(user_id, member:profiles!group_members_user_id_fkey(full_name, role))')
      .order('name'),
    supabase.from('permission_catalog').select('key, label'),
  ])

  const all: GroupRow[] = (groups ?? []).map(g => ({
    id: g.id,
    name: g.name,
    description: g.description,
    is_active: g.is_active,
    members: (g.group_members ?? []).map(m => {
      const p = one(m.member as { full_name: string; role: string } | { full_name: string; role: string }[] | null)
      return { name: p?.full_name ?? 'A removed user', role: p?.role ?? null }
    }),
    permissionLabels: (g.group_permissions ?? []).map(p => permissionLabel(p.permission, catalog ?? [])),
  }))
  // Active groups first, then archived; each by name.
  const rows = filterGroups(all, q).sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name))

  return (
    <PendingNavProvider>
      <ListCard label="Groups" delay={0}>
        <TabToolbar
          path="/super-admin/permissions/groups"
          q={q}
          searchLabel="Search groups"
          placeholder="Search groups, members or permissions"
          action={{ href: '/super-admin/permissions/groups/new', label: 'Create group' }}
        />
        <p className="m-0 border-b border-hmm-line px-[18px] py-2.5 text-[12.5px] text-hmm-muted max-sm:px-4">
          Give several people the same access at once. A group setting overrides each member’s role default; an individual exception overrides the group.
        </p>
        <PendingArea>
          {error ? (
            <ErrorState title="We couldn’t load the groups" text="Please refresh the page to try again." />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={P.users}
              title={q ? 'Nothing matches your search' : 'No groups yet'}
              text={q ? 'Try a different group, person or permission.' : 'Create one to give a set of people the same extra (or reduced) access.'}
            />
          ) : (
            <ScrollTable label="Groups" minWidth={760} className={`${PINNED} overflow-x-auto`}>
              <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
                <thead>
                  <tr>
                    <th scope="col" className={TH}>Name</th>
                    <th scope="col" className={TH}>Description</th>
                    <th scope="col" className={TH}>Members</th>
                    <th scope="col" className={TH}>Status</th>
                    <th scope="col" className={`${TH} text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(g => (
                    <tr key={g.id} className="hover:bg-hmm-subtle">
                      <th scope="row" className={`${TD} text-left font-normal`}>
                        <span className="flex min-w-0 flex-col">
                          <b className="font-semibold text-hmm-ink">{g.name}</b>
                          <small className="text-[12px] text-hmm-muted">{plural(g.permissionLabels.length, 'permission')} set</small>
                        </span>
                      </th>
                      <td className={`${TD} max-w-[320px] text-hmm-ink-2`}>{g.description ?? '—'}</td>
                      <td className={TD}>
                        {g.members.length === 0 ? (
                          <span className="text-hmm-muted">No members</span>
                        ) : (
                          <span className="flex items-center gap-1" title={g.members.map(m => m.name).join(', ')}>
                            <span className="sr-only">{plural(g.members.length, 'member')}: {g.members.map(m => m.name).join(', ')}</span>
                            <span aria-hidden="true" className="flex -space-x-1.5">{g.members.slice(0, 3).map((m, i) => <Avatar key={i} name={m.name} small />)}</span>
                            {g.members.length > 3 && <em aria-hidden="true" className="ml-1 text-[12px] font-semibold not-italic text-hmm-muted">+{g.members.length - 3}</em>}
                          </span>
                        )}
                      </td>
                      <td className={TD}><Pill tone={g.is_active ? 'ok' : 'none'}>{g.is_active ? 'Active' : 'Archived'}</Pill></td>
                      <td className={`${TD} text-right`}>
                        <Link href={`/super-admin/permissions/groups/${g.id}`} className={`${BTN_S} ${BTN_SM}`}>
                          {g.is_active ? 'Manage' : 'View'}<span className="sr-only"> {g.name}</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollTable>
          )}
        </PendingArea>
      </ListCard>
    </PendingNavProvider>
  )
}
