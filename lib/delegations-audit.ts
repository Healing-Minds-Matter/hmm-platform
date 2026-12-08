// Story 9.4 Scenario 05: how delegation entries read on Permissions → Audit
// History — delegator → delegate, role delegated, period, and (for the
// scheduled entries) when it actually started or expired. Pure, so it can be
// unit-tested; names are looked up by the page.

import { formatOrgDate } from '@/lib/org-date'
import { formatAuditWhen } from '@/lib/permission-audit'

type Details = Record<string, unknown>

const ROLE_LABEL: Record<string, string> = {
  super_admin: 'Super Admin',
  champion: 'Champion',
  gatekeeper: 'Gatekeeper',
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

/** Every person id named in delegation entries, for one name lookup. */
export function delegationPeopleIds(entries: { action: string; details: Details | null }[]): string[] {
  const ids = new Set<string>()
  for (const e of entries) {
    if (!e.action.startsWith('role_delegation.') || !e.details) continue
    for (const id of [e.details.delegator_id, e.details.delegate_id]) if (str(id)) ids.add(id as string)
    if (Array.isArray(e.details.delegate_ids)) for (const id of e.details.delegate_ids) if (str(id)) ids.add(id as string)
  }
  return [...ids]
}

function periodText(startsAt: unknown, endsAt: unknown): string | null {
  const s = str(startsAt)
  const e = str(endsAt)
  if (!s || !e) return null
  return `${formatOrgDate(s, { dateStyle: 'medium' })} – ${formatOrgDate(e, { dateStyle: 'medium' })}`
}

/** One line of details for a role_delegation.* entry. */
export function describeDelegationEntry(action: string, d: Details, names: Map<string, string>): string {
  const who = (id: unknown) => (str(id) ? names.get(id as string) ?? 'a removed user' : null)
  const parts: string[] = []

  const delegator = who(d.delegator_id)
  const delegates = Array.isArray(d.delegate_ids)
    ? (d.delegate_ids as unknown[]).map(who).filter((n): n is string => !!n)
    : [who(d.delegate_id)].filter((n): n is string => !!n)
  if (delegator || delegates.length) parts.push(`${delegator ?? '—'} → ${delegates.length ? delegates.join(', ') : '—'}`)

  const role = str(d.role_delegated)
  if (role) parts.push(`${ROLE_LABEL[role] ?? role} role`)

  const period = periodText(d.starts_at, d.ends_at)
  if (period) parts.push(period)
  else if (Array.isArray(d.periods) && d.periods.length === 1) {
    const p = d.periods[0] as Details
    const one = periodText(p.starts_at, p.ends_at)
    if (one) parts.push(one)
  }

  const occurred = str(d.occurred_at)
  if (occurred && action === 'role_delegation.activated') parts.push(`started ${formatAuditWhen(occurred)}`)
  if (occurred && action === 'role_delegation.expired') parts.push(`expired ${formatAuditWhen(occurred)}`)

  return parts.join(' · ')
}
