import { ScrollTable } from '@/components/scroll-table'

export type PermissionSource = 'individual' | 'group' | 'role' | 'delegated'

export interface EffectiveRow {
  permission: string
  is_enabled: boolean
  source: PermissionSource
  source_detail: Record<string, unknown> | null
}

const SOURCE_LABEL: Record<PermissionSource, string> = {
  individual: 'Individual',
  group: 'Group',
  role: 'Role Default',
  delegated: 'Delegated',
}

const SOURCE_PILL: Record<PermissionSource, string> = {
  individual: 'bg-blue-100 text-blue-700',
  group: 'bg-purple-100 text-purple-700',
  role: 'bg-gray-100 text-gray-600',
  delegated: 'bg-amber-100 text-amber-700',
}

// 'hmm': the redesign's colours (light/dark), used by the redesigned champion
// Permissions panel. The Permissions section keeps 'classic' until it's redesigned.
const HMM_SOURCE_PILL: Record<PermissionSource, string> = {
  individual: 'bg-hmm-navy-soft text-hmm-link',
  group: 'bg-hmm-teal-soft text-hmm-teal',
  role: 'bg-hmm-subtle text-hmm-muted',
  delegated: 'bg-hmm-amber-tint text-hmm-amber-ink',
}

const LOOK = {
  classic: {
    box: 'overflow-hidden rounded-xl bg-white shadow-[0px_1px_1px_rgba(0,0,0,0.05)]',
    empty: 'text-[#94A3B8]',
    scroll: undefined as string | undefined,
    head: 'border-b border-[#F1F5F9] bg-[#F8FAFC] text-left text-[11px] font-bold uppercase tracking-[0.55px] text-[#64748B]',
    body: 'divide-y divide-[#F1F5F9]',
    row: 'hover:bg-slate-50',
    name: 'text-[#0F172A]',
    why: 'text-[#475569]',
    allow: 'bg-green-100 text-green-700',
    deny: 'bg-red-100 text-red-700',
    pill: SOURCE_PILL,
    nowrap: '',
  },
  hmm: {
    box: 'overflow-hidden rounded-2xl border border-hmm-line bg-hmm-surface',
    empty: 'text-hmm-muted',
    // Phones/tablets: the pinned first column takes the theme's solid background.
    scroll: 'relative max-lg:[&_thead_tr>*:first-child]:bg-hmm-surface! max-lg:[&_tbody_tr>*:first-child]:bg-hmm-surface! max-lg:[&_tr>*:first-child]:shadow-[1px_0_0_var(--hmm-line)]!',
    head: 'border-b border-hmm-line text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted',
    body: 'divide-y divide-hmm-line',
    row: 'hover:bg-hmm-subtle',
    name: 'text-hmm-ink',
    why: 'text-hmm-ink-2',
    allow: 'bg-hmm-ok-soft text-hmm-ok',
    deny: 'bg-hmm-err-soft text-hmm-err',
    pill: HMM_SOURCE_PILL,
    nowrap: 'whitespace-nowrap',
  },
}

export function roleLabel(role: string) {
  return role === 'champion' ? 'Champion' : role === 'gatekeeper' ? 'Gatekeeper' : role
}

function whyText(row: EffectiveRow, roleName: string): string {
  const detail = row.source_detail ?? {}
  if (row.source === 'individual') return 'Set directly for this user, overriding any group or role default.'
  if (row.source === 'group') {
    const key = row.is_enabled ? 'allowing_groups' : 'denying_groups'
    const groups = (detail[key] as { id: string; name: string }[] | undefined) ?? []
    const names = groups.map(g => g.name).join(', ') || 'a group'
    return `${row.is_enabled ? 'Allowed' : 'Denied'} by group: ${names}.`
  }
  if (row.source === 'role') {
    if (detail.note) return `No ${roleName} role default configured for this permission — defaults to Deny.`
    return `Inherited from the ${roleName} role default.`
  }
  return ''
}

export function EffectivePermissionsTable({ rows, roleName, theme = 'classic' }: { rows: EffectiveRow[]; roleName: string; theme?: 'classic' | 'hmm' }) {
  const sorted = rows.slice().sort((a, b) => a.permission.localeCompare(b.permission))
  const L = LOOK[theme]

  return (
    <div className={L.box}>
      {sorted.length === 0 ? (
        <div className={`p-12 text-center text-sm ${L.empty}`}>
          No permissions apply to this user yet.
        </div>
      ) : (
        <ScrollTable label="Effective permissions" minWidth={640} className={L.scroll}>
        <table className="w-full">
          <thead>
            <tr className={L.head}>
              <th className="px-6 py-3">Permission</th>
              <th className="px-6 py-3">Effective Result</th>
              <th className="px-6 py-3">Layer</th>
              <th className="px-6 py-3">Why</th>
            </tr>
          </thead>
          <tbody className={L.body}>
            {sorted.map(row => (
              <tr key={row.permission} className={L.row}>
                <td className={`px-6 py-4 text-[13px] font-semibold ${L.name}`}>{row.permission}</td>
                <td className="px-6 py-4">
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-[0.44px] ${L.nowrap} ${
                    row.is_enabled ? L.allow : L.deny
                  }`}>
                    {row.is_enabled ? 'Allow' : 'Deny'}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-[0.44px] ${L.nowrap} ${L.pill[row.source]}`}>
                    {SOURCE_LABEL[row.source]}
                  </span>
                </td>
                <td className={`px-6 py-4 text-[13px] ${L.why}`}>{whyText(row, roleName)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </ScrollTable>
      )}
    </div>
  )
}
