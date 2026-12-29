// Super Admin dashboard: certificates expiring within 90 days (portal redesign,
// Nov 2026). Active Champions and Gatekeepers in active clubs (the people the
// dashboard counts), soonest first; each opens that person's page.

import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { todayDateString } from '@/lib/org-date'
import { daysLeftText, expiringList, type ExpiringRow, type Person } from '@/lib/dashboard-expiring'
import { dataOf, tryLoad } from '@/lib/load-error'
import { LoadErrorCard } from '@/components/load-error'

const SHOWN = 5

const initials = (name: string) => name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()

async function loadExpiring() {
  const supabase = await createClient()
  const clubs = dataOf(await supabase.from('clubs').select('id, name').eq('is_active', true), 'clubs')
  const clubIds = (clubs ?? []).map(c => c.id)
  const [people, rows, types] = await Promise.all([
    clubIds.length
      ? supabase.from('profiles').select('id, full_name, role, club_id').in('role', ['champion', 'gatekeeper']).eq('is_active', true).in('club_id', clubIds)
        .then(r => dataOf(r, 'people'))
      : Promise.resolve([] as Person[]),
    supabase.from('certificate_statuses').select('holder_id, type_id, expires_on').eq('is_current', true).is('removed_at', null).eq('status', 'expiring_soon')
      .then(r => dataOf(r, 'certificates')),
    supabase.from('certification_type_statuses').select('id, name').then(r => dataOf(r, 'certification types')),
  ])
  return expiringList(
    ((rows ?? []) as ExpiringRow[]).filter(r => r.expires_on),
    (people ?? []) as Person[],
    new Map((types ?? []).map(t => [t.id, t.name])),
    new Map((clubs ?? []).map(c => [c.id, c.name])),
    todayDateString(),
  )
}

export async function ExpiringCard() {
  const items = await tryLoad(loadExpiring)
  // HMM-631: a failed read is not shown as "Nothing expires".
  if (!items) return <LoadErrorCard title="Certifications expiring" className="h-full" delay={480} />
  const linkClass = 'rounded font-semibold text-hmm-link hover:underline focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

  return (
    <article className="hmm-card hmm-rise flex h-full min-w-0 flex-col px-[22px] py-5 max-sm:p-[18px]" style={{ '--d': '480ms' } as React.CSSProperties}>
      <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-[1_1_160px]">
          <h2 className="font-[family-name:var(--font-inter)]! text-[15.5px] font-semibold! tracking-[-0.01em]! text-hmm-ink">Certifications expiring</h2>
          <p className="mt-0.5 text-[12.5px] text-hmm-muted">
            {items.length} certificate{items.length === 1 ? '' : 's'} expiring within 90 days (Champions and Gatekeepers)
          </p>
        </div>
        <span className="flex-none rounded-full bg-hmm-warn-soft px-[9px] py-[3px] text-[11.5px] font-semibold tabular-nums text-hmm-warn" aria-label={`${items.length} expiring`}>
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-8 text-center text-[13px] text-hmm-muted">Nothing expires in the next 90 days.</p>
      ) : (
        <ul className="flex flex-1 flex-col">
          {items.slice(0, SHOWN).map(i => (
            <li key={`${i.holderId}-${i.typeName}-${i.expiresOn}`} className="border-hmm-line [&+&]:border-t">
              <Link
                href={`/super-admin/${i.role === 'champion' ? 'champions' : 'gatekeepers'}/${i.holderId}`}
                className="group -mx-2 flex items-center gap-3 rounded-[10px] px-2 py-[11px] transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
              >
                <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-full border border-hmm-glass-line bg-hmm-navy-soft text-[12.5px] font-semibold text-hmm-navy transition-transform group-hover:scale-105">
                  {initials(i.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[13.5px] font-semibold text-hmm-ink">{i.name}</b>
                  <span className="block truncate text-[12px] text-hmm-muted">{[i.typeName, i.clubName].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="flex-none whitespace-nowrap rounded-full bg-hmm-warn-soft px-[9px] py-[3px] text-[11.5px] font-semibold tabular-nums text-hmm-warn">
                  {daysLeftText(i.daysLeft)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3.5 flex flex-wrap justify-between gap-3 border-t border-hmm-line pt-3 text-[12.5px] text-hmm-muted">
        <span>{items.length > SHOWN ? `${SHOWN} of ${items.length} shown` : `${items.length} in all`}</span>
        <span className="flex gap-3">
          <Link href="/super-admin/gatekeepers?cstatus=expiring_soon" className={linkClass}>Gatekeepers →</Link>
          <Link href="/super-admin/champions?cstatus=expiring_soon" className={linkClass}>Champions →</Link>
        </span>
      </div>
    </article>
  )
}
