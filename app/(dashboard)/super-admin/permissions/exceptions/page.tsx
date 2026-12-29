import { ScrollTable } from '@/components/scroll-table'
import { ListCard } from '@/components/hmm/page-header'
import { EmptyState, ErrorState } from '@/components/hmm/list-states'
import { PendingArea, PendingNavProvider } from '@/components/hmm/pending-nav'
import { createClient } from '@/lib/supabase/server'
import { permissionLabel } from '@/lib/permissions-catalog'
import { ExceptionRevokeButton } from './exception-revoke-button'
import { TabToolbar } from '../tab-toolbar'
import { P, PINNED, Person, Pill, TD, TH } from '../perm-ui'
import { filterExceptions, one, parseQuery, roleName, type ExceptionRow } from '../permissions-view'

export default async function ExceptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const q = parseQuery((await searchParams).q)
  const supabase = await createClient()

  const [{ data: overrides, error }, { data: catalog }] = await Promise.all([
    supabase
      .from('role_overrides')
      .select('id, user_id, permission, is_enabled, updated_at, profiles!role_overrides_user_id_fkey(full_name, role, club:clubs!profiles_club_id_fkey(name))')
      .order('updated_at', { ascending: false }),
    supabase.from('permission_catalog').select('key, label'),
  ])

  const all: ExceptionRow[] = (overrides ?? []).map(o => {
    const profile = one(o.profiles as unknown as { full_name: string; role: string; club: { name: string } | { name: string }[] | null } | null)
    return {
      id: o.id,
      user_id: o.user_id,
      permission: o.permission,
      is_enabled: o.is_enabled,
      name: profile?.full_name ?? null,
      role: profile?.role ?? null,
      club: one(profile?.club)?.name ?? null,
      label: permissionLabel(o.permission, catalog ?? []),
    }
  })
  const rows = filterExceptions(all, q)

  return (
    <PendingNavProvider>
      <ListCard label="Individual exceptions" delay={0}>
        <TabToolbar
          path="/super-admin/permissions/exceptions"
          q={q}
          searchLabel="Search exceptions"
          placeholder="Search by person, club or permission"
          action={{ href: '/super-admin/permissions/exceptions/new', label: 'Add exception' }}
        />
        <p className="m-0 border-b border-hmm-line px-[18px] py-2.5 text-[12.5px] text-hmm-muted max-sm:px-4">
          Exceptions override both group settings and role defaults, so review them from time to time.
        </p>
        <PendingArea>
          {error ? (
            <ErrorState title="We couldn’t load the exceptions" text="Please refresh the page to try again." />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={P.key}
              title={q ? 'Nothing matches your search' : 'No individual exceptions are set'}
              text={q ? 'Try a different name or permission.' : 'Add one to allow or deny a permission for one named person.'}
            />
          ) : (
            <ScrollTable label="Individual exceptions" minWidth={760} className={`${PINNED} overflow-x-auto`}>
              <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
                <thead>
                  <tr>
                    <th scope="col" className={TH}>Person</th>
                    <th scope="col" className={TH}>Role</th>
                    <th scope="col" className={TH}>Permission</th>
                    <th scope="col" className={TH}>Setting</th>
                    <th scope="col" className={`${TH} text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.id} className="hover:bg-hmm-subtle">
                      <th scope="row" className={`${TD} text-left font-normal`}><Person name={r.name ?? 'A removed user'} sub={r.club} /></th>
                      <td className={`${TD} text-hmm-ink-2`}>{roleName(r.role)}</td>
                      <td className={TD}>{r.label}</td>
                      <td className={TD}><Pill tone={r.is_enabled ? 'ok' : 'deny'}>{r.is_enabled ? 'Allow' : 'Deny'}</Pill></td>
                      <td className={`${TD} text-right`}>
                        <ExceptionRevokeButton overrideId={r.id} userId={r.user_id} permission={r.permission} name={r.name} label={r.label} role={r.role} />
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
