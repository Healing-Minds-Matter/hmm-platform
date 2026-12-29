import Link from 'next/link'
import type { NotLoggedInGatekeeper } from '@/actions/champion-dashboard'
import { DASHBOARD_TEXT, fill } from '@/lib/champion/text'
import { CARD, CardHead, ROW_LINK } from './dashboard-ui'

const T = DASHBOARD_TEXT.onboarding

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase()
}

// Real, not fabricated: reads Supabase Auth's own last_sign_in_at (set the
// moment any invited user first authenticates) — genuinely tracks "added but
// never logged in" even though no Gatekeeper mobile app exists yet to log
// in from. Figma's Mobile-App-Status-column equivalent on the Super Admin
// Gatekeepers screen was excluded for lacking exactly this kind of backing;
// this one has it. Each row opens the Gatekeeper's page.
// `data` is null when the sign-in status couldn't be read (HMM-633): the card
// says so rather than listing everyone, or no one, as not logged in.
export function OnboardingStatusWidget({ data }: { data: NotLoggedInGatekeeper[] | null }) {
  return (
    <article className={CARD} style={{ '--d': '480ms' } as React.CSSProperties}>
      <CardHead title={T.title} sub={T.sub} />
      {data === null ? (
        <p className="m-0 text-[14px] text-hmm-err">{T.loadFailed}</p>
      ) : data.length === 0 ? (
        <p className="m-0 text-[14px] text-hmm-muted">{T.allIn}</p>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col p-0">
            {data.slice(0, 5).map(g => (
              <li key={g.id} className="[&+&]:border-t [&+&]:border-hmm-line">
                <Link href={`/champion/gatekeepers/${g.id}`} className={ROW_LINK}>
                  <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-full border border-hmm-glass-line bg-hmm-navy-soft text-[12.5px] font-semibold text-hmm-navy transition-transform duration-200 group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
                    {initials(g.full_name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[13.5px] font-semibold leading-normal text-hmm-ink">{g.full_name}</b>
                    <span className="block truncate text-[12px] leading-normal text-hmm-muted">{g.email}</span>
                  </span>
                  <span className="inline-flex flex-none items-center gap-[5px] rounded-full bg-hmm-warn-soft px-[9px] py-[3px] text-[11.5px] font-semibold leading-normal whitespace-nowrap text-hmm-warn max-[761px]:whitespace-normal">
                    <i aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full bg-current" />
                    {T.notLoggedIn}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {data.length > 5 && <p className="m-0 text-[14px] text-hmm-muted">{fill(T.more, { n: data.length - 5 })}</p>}
        </>
      )}
    </article>
  )
}
