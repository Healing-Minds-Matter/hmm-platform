// One person's access, grouped by module, with the layer that decided each
// permission (portal redesign, HMM-346). Shown in the "Check a person's
// access" sheet and on its own page. Server-safe.

import Link from 'next/link'
import { Icon } from '@/components/hmm/ui'
import { LINK, P, Person } from '../perm-ui'
import { roleName, type AccessItem } from '../permissions-view'
import type { AccessResult } from './load-access'

const LAYER: Record<AccessItem['source'], { mark: string; cls: string; name: string }> = {
  individual: { mark: '1', cls: 'bg-hmm-amber-tint text-hmm-amber-ink', name: 'Layer 1, individual exception' },
  group: { mark: '2', cls: 'bg-hmm-navy-soft text-hmm-link', name: 'Layer 2, group setting' },
  role: { mark: '3', cls: 'bg-hmm-subtle text-hmm-ink-2', name: 'Layer 3, role default' },
  delegated: { mark: 'D', cls: 'bg-hmm-teal-soft text-hmm-teal', name: 'Borrowed through a delegation' },
  other: { mark: '?', cls: 'bg-hmm-subtle text-hmm-ink-2', name: 'Other' },
}

export function AccessView({ result }: { result: AccessResult }) {
  if (result.kind === 'none') {
    return <p className="m-0 py-2 text-[13.5px] text-hmm-muted">Search for a Champion or Gatekeeper to see their access.</p>
  }
  if (result.kind === 'not_found') {
    return <p role="alert" className="m-0 py-2 text-[13.5px] text-hmm-ink-2">That person can’t be found. They may have been removed, or they aren’t a Champion or Gatekeeper.</p>
  }
  const { person, modules, allowed, total, error } = result
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-hmm-glass-line bg-hmm-subtle p-3.5">
        <span className="min-w-0 flex-1">
          <Person name={person.name} sub={[roleName(person.role), person.club, person.active ? null : 'Inactive'].filter(Boolean).join(' · ')} />
        </span>
        {!error && <span className="text-[12.5px] font-semibold text-hmm-ink-2">{allowed} of {total} allowed</span>}
      </div>
      {error ? (
        <p role="alert" className="m-0 rounded-xl border border-hmm-err/40 bg-hmm-err-soft px-3.5 py-3 text-[13px] text-hmm-ink">
          This person’s permissions couldn’t be loaded. Please try again.
        </p>
      ) : modules.length === 0 ? (
        <p className="m-0 text-[13.5px] text-hmm-muted">No permissions apply to this person yet.</p>
      ) : (
        modules.map(m => (
          <section key={m.title} aria-label={m.title}>
            <h3 className="m-0 mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted">{m.title}</h3>
            <ul className="m-0 flex list-none flex-col rounded-2xl border border-hmm-glass-line bg-hmm-subtle px-3.5 py-1">
              {m.items.map((it, i) => (
                <li key={it.key} className={`flex items-center gap-3 py-2.5 ${i > 0 ? 'border-t border-hmm-line' : ''}`}>
                  <span className={`grid h-6 w-6 flex-none place-items-center rounded-full ${it.allowed ? 'bg-hmm-ok-soft text-hmm-ok' : 'bg-hmm-err-soft text-hmm-err'}`}>
                    <Icon className="h-3.5 w-3.5">{it.allowed ? P.check : P.x}</Icon>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="text-[13px] font-semibold text-hmm-ink">{it.label}<span className="sr-only">: {it.allowed ? 'allowed' : 'not allowed'}</span></b>
                    <small className="text-[12px] text-hmm-muted">
                      {it.why}{it.superAdminOnly ? `${it.why ? ' · ' : ''}Super Admin only` : ''}
                    </small>
                  </span>
                  <span title={LAYER[it.source].name} className={`grid h-[22px] w-[22px] flex-none place-items-center rounded-full text-[11px] font-bold ${LAYER[it.source].cls}`}>
                    <span aria-hidden="true">{LAYER[it.source].mark}</span><span className="sr-only">{LAYER[it.source].name}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      <Link href={`/super-admin/permissions/effective/${person.id}`} className={`inline-flex items-center gap-1 self-start text-[13px] ${LINK}`}>
        See full breakdown<Icon className="h-4 w-4">{P.arrow}</Icon>
      </Link>
    </div>
  )
}
