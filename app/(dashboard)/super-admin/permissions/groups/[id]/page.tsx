import { notFound } from 'next/navigation'
import { ScrollTable } from '@/components/scroll-table'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { GroupPermissionControl } from './group-permission-control'
import { GroupMemberAddForm } from './group-member-add-form'
import { GroupMemberRemoveButton } from './group-member-remove-button'
import { GroupArchiveButton } from './group-archive-button'
import { groupPermissionKeys, inUse, SUPER_ADMIN_ONLY_REASON, type CatalogRow } from '@/lib/permissions-catalog'
import { BackLink, Person, Pill, PINNED, TD, TH } from '../../perm-ui'
import { one, plural, roleName } from '../../permissions-view'

// Manage group (portal redesign, HMM-346): members, group permissions
// (Not set / Allow / Deny) and Archive, on a page under the Groups tab.
export default async function GroupDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const { data: group } = await supabase
    .from('permission_groups')
    .select('id, name, description, is_active')
    .eq('id', id)
    .single()

  if (!group) notFound()

  const [{ data: members, error: membersError }, { data: groupPerms }, { count: activePeopleCount }, { data: permissionRows, error: permissionsError }, { data: catalog, error: catalogError }] = await Promise.all([
    // HMM-632: every member, read in batches (a single read stops at 1,000).
    fetchAllRows((from, to) => supabase
      .from('group_members')
      .select('user_id, profiles!group_members_user_id_fkey(full_name, email, role, is_active, club:clubs!profiles_club_id_fkey(name))')
      .eq('group_id', id)
      .order('user_id').range(from, to))
      .then(data => ({ data, error: null }), (error: unknown) => ({ data: null, error })),
    supabase
      .from('group_permissions')
      .select('permission, is_enabled')
      .eq('group_id', id),
    // Only how many could be added: the picker searches people as you type (HMM-632).
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .in('role', ['champion', 'gatekeeper'])
      .eq('is_active', true),
    supabase
      .from('permissions')
      .select('permission'),
    // Labels and categories, so keys show in plain English under their module (Story 10.15).
    supabase
      .from('permission_catalog')
      .select('key, label, category, display_order, restricted_to'),
  ])

  type MemberProfile = { full_name: string; role: string; is_active: boolean; club: { name: string } | { name: string }[] | null }
  const memberRows = (members ?? [])
    .map(m => {
      const profile = one(m.profiles as MemberProfile | MemberProfile[] | null)
      return { user_id: m.user_id, name: profile?.full_name ?? null, role: profile?.role ?? null, active: !!profile?.is_active, club: one(profile?.club)?.name ?? null }
    })
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
  const activeMembers = memberRows.filter(m => m.active && (m.role === 'champion' || m.role === 'gatekeeper')).length
  const anyoneToAdd = (activePeopleCount ?? 0) > activeMembers

  const settingByPermission: Record<string, 'allow' | 'deny'> = {}
  for (const gp of groupPerms ?? []) {
    settingByPermission[gp.permission] = gp.is_enabled ? 'allow' : 'deny'
  }
  const permissionKeys = Array.from(new Set((permissionRows ?? []).map(p => p.permission))).filter(inUse).sort()
  const permissionGroups = groupPermissionKeys(permissionKeys, (catalog ?? []) as CatalogRow[])
  const loadError = !!permissionsError || !!catalogError
  const card = 'hmm-card min-w-0 overflow-hidden hover:transform-none!'

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <BackLink href="/super-admin/permissions/groups">Back to Groups</BackLink>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h2 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[22px] font-bold! tracking-[-0.02em]! text-hmm-ink">{group.name}</h2>
            <Pill tone={group.is_active ? 'ok' : 'none'}>{group.is_active ? 'Active' : 'Archived'}</Pill>
          </div>
          {group.description && <p className="m-0 mt-1 max-w-[64ch] text-[13.5px] text-hmm-ink-2">{group.description}</p>}
        </div>
        {group.is_active && <GroupArchiveButton groupId={group.id} groupName={group.name} />}
      </div>

      {!group.is_active && (
        <p role="status" className="m-0 rounded-xl border border-hmm-line bg-hmm-subtle px-3.5 py-2.5 text-[13px] text-hmm-ink-2">
          This group is archived. Its permissions no longer apply to members.
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start gap-5 max-lg:grid-cols-1">
        <section aria-labelledby="members-h" className={card}>
          <div className="flex items-center gap-2 border-b border-hmm-line px-[18px] py-3.5 max-sm:px-4">
            <h3 id="members-h" className="m-0 flex-1 font-[family-name:var(--font-inter)]! text-[14px] font-bold! tracking-normal! text-hmm-ink">Members</h3>
            <span className="rounded-full bg-hmm-subtle px-2 py-px text-[11.5px] font-semibold text-hmm-ink-2">{memberRows.length}</span>
          </div>
          {membersError ? (
            <p role="alert" className="m-0 px-[18px] py-4 text-[13px] text-hmm-err">The members couldn’t be loaded. Please refresh the page and try again.</p>
          ) : memberRows.length === 0 ? (
            <p className="m-0 px-[18px] py-4 text-[13px] text-hmm-muted">No members yet.</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {memberRows.map(m => (
                <li key={m.user_id} className="flex items-center gap-3 border-b border-hmm-line px-[18px] py-3 last:border-b-0 max-sm:px-4">
                  <span className="min-w-0 flex-1"><Person name={m.name ?? 'A removed user'} sub={[roleName(m.role), m.club].filter(Boolean).join(' · ')} /></span>
                  <GroupMemberRemoveButton groupId={group.id} groupName={group.name} userId={m.user_id} name={m.name} />
                </li>
              ))}
            </ul>
          )}
          {group.is_active && (
            <div className="border-t border-hmm-line px-[18px] py-4 max-sm:px-4">
              <GroupMemberAddForm groupId={group.id} anyoneToAdd={anyoneToAdd} />
            </div>
          )}
        </section>

        <section aria-labelledby="group-perms-h" className={card}>
          <div className="border-b border-hmm-line px-[18px] py-3.5 max-sm:px-4">
            <h3 id="group-perms-h" className="m-0 font-[family-name:var(--font-inter)]! text-[14px] font-bold! tracking-normal! text-hmm-ink">Group permissions</h3>
            <p className="m-0 mt-0.5 text-[12.5px] text-hmm-muted">
              Allow or Deny overrides the role default for every member; Deny wins if a member is also in another group that allows it. Not set leaves the role default. {plural(Object.keys(settingByPermission).length, 'permission')} set.
            </p>
          </div>
          {loadError ? (
            <p role="alert" className="m-0 px-[18px] py-4 text-[13px] text-hmm-err">
              The permission list couldn’t be loaded. Please refresh the page and try again.
            </p>
          ) : permissionKeys.length === 0 ? (
            <p className="m-0 px-[18px] py-4 text-[13px] text-hmm-muted">No permissions configured yet.</p>
          ) : (
            // Phones: each row stacks (name, then Not set / Allow / Deny) so the
            // controls aren't off-screen behind a sideways scroll.
            <ScrollTable label="Group permissions" minWidth={460} className={`${PINNED} overflow-x-auto max-sm:[&>table]:min-w-0`}>
              <table className="w-full border-collapse text-[13.5px] text-hmm-ink max-sm:block">
                <caption className="sr-only">Group permissions by module</caption>
                <thead className="sr-only">
                  <tr><th scope="col">Permission</th><th scope="col">Setting</th></tr>
                </thead>
                {permissionGroups.map(g => (
                  <tbody key={g.category || 'other'} className="max-sm:block">
                    <tr className="max-sm:flex max-sm:flex-col">
                      <th scope="colgroup" colSpan={2} className={`${TH} bg-hmm-subtle`}>{g.title}</th>
                    </tr>
                    {g.items.map(item => (
                      <tr key={item.key} className="hover:bg-hmm-subtle max-sm:flex max-sm:flex-col">
                        <th scope="row" className={`${TD} text-left font-normal max-sm:border-b-0 max-sm:pb-1.5`}>
                          <b className="font-semibold">{item.label}</b>
                          {item.superAdminOnly && (
                            <span id={`group-${item.key}-locked`} className="mt-0.5 block text-[12px] text-hmm-ink-2">
                              {SUPER_ADMIN_ONLY_REASON} Deny or Not set only.
                            </span>
                          )}
                        </th>
                        <td className={`${TD} text-right max-sm:pt-0 max-sm:text-left`}>
                          <GroupPermissionControl
                            groupId={group.id}
                            permission={item.key}
                            label={item.label}
                            allowLocked={item.superAdminOnly}
                            lockedReasonId={item.superAdminOnly ? `group-${item.key}-locked` : undefined}
                            initialSetting={settingByPermission[item.key] ?? 'unset'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </ScrollTable>
          )}
        </section>
      </div>
    </div>
  )
}
