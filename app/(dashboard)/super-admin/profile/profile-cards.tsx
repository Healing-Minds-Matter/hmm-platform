// The three summary cards on the Profile page (HMM-475), from the design:
// Clubs you oversee, Network certification rate and Cover while away. The
// first two show the Dashboard's figures and load on their own (Suspense), so
// the rest of the page never waits for them.

import Link from 'next/link'
import { Suspense, type CSSProperties, type ReactNode } from 'react'
import { Icon } from '@/components/hmm/ui'
import { loadNetworkFigures } from './load-profile'
import { coverCard, type Delegation, type NetworkFigures } from './profile-model'
import { TEXT_LINK } from './profile-ui'

const CI = {
  clubs: <path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6" />,
  cert: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
}

const BAR_TONE: Record<NetworkFigures['certification']['bar'][number]['key'], string> = {
  valid: 'bg-hmm-chart-ok',
  expiring: 'bg-hmm-amber',
  expired: 'bg-hmm-chart-err',
  none: 'bg-hmm-chart-none',
}

// Same frame as the Dashboard's figure cards (components/dashboard/overview-kpis.tsx).
function Card({ icon, label, delay, busy, className = '', children }: {
  icon: ReactNode
  label: string
  delay: number
  busy?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <article aria-busy={busy} className={`hmm-card hmm-rise flex min-w-0 flex-col p-2 ${className}`} style={{ '--d': `${delay}ms` } as CSSProperties}>
      <h2 className="m-0 flex items-center gap-2 px-2.5 pb-3 pt-2.5 font-[family-name:var(--font-inter)]! text-[13.5px] font-semibold! tracking-normal! text-hmm-ink">
        <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-hmm-amber-tint text-hmm-amber-ink"><Icon>{icon}</Icon></span>
        {label}
      </h2>
      <div className="grid min-h-[116px] flex-1 grid-cols-[minmax(0,1fr)_auto] content-end gap-x-3 gap-y-2.5 rounded-[14px] border border-hmm-line bg-hmm-inset p-4">
        {children}
      </div>
    </article>
  )
}

const Figure = ({ children }: { children: ReactNode }) => (
  <p className="col-start-1 m-0 self-end whitespace-nowrap font-[family-name:var(--font-jakarta)] text-[32px] font-extrabold leading-none tracking-[-0.02em] text-hmm-ink tabular-nums">{children}</p>
)

const Note = ({ children }: { children: ReactNode }) => (
  <p className="col-span-2 m-0 break-words text-[12.5px] text-hmm-ink-2">{children}</p>
)

/** Decorative: the same figures are in the card's text. */
function Gauge({ pct, text }: { pct: number; text: string }) {
  return (
    <div aria-hidden="true" className="col-start-2 row-start-1 h-[62px] w-[110px] self-start">
      <svg viewBox="0 0 110 62" className="h-full w-full overflow-visible">
        <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-hmm-chart-track" />
        {pct > 0 && (
          <path d="M10 56 A45 45 0 0 1 100 56" fill="none" strokeWidth="10" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} className="stroke-hmm-chart-ok" />
        )}
        <text x="55" y="54" textAnchor="middle" className="fill-hmm-ink font-[family-name:var(--font-jakarta)] text-[14px] font-extrabold">{text}</text>
      </svg>
    </div>
  )
}

async function NetworkCards() {
  const figures = await loadNetworkFigures()
  if (!figures) {
    const failed = <><Figure>–</Figure><Note>We couldn’t load this figure. Refresh the page to try again.</Note></>
    return (
      <>
        <Card icon={CI.clubs} label="Clubs you oversee" delay={60}>{failed}</Card>
        <Card icon={CI.cert} label="Network certification rate" delay={90}>{failed}</Card>
      </>
    )
  }
  const { clubs, certification } = figures
  return (
    <>
      <Card icon={CI.clubs} label="Clubs you oversee" delay={60}>
        <Figure>{clubs.total}</Figure>
        <Gauge pct={clubs.pct} text={clubs.gauge} />
        <Note>{clubs.note}</Note>
      </Card>
      <Card icon={CI.cert} label="Network certification rate" delay={90}>
        <Figure>{certification.value}</Figure>
        <div role="img" aria-label={certification.barLabel} className="col-span-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-hmm-subtle">
          {certification.bar.map(b => <span key={b.key} className={`h-full ${BAR_TONE[b.key]}`} style={{ width: `${b.pct}%` }} />)}
        </div>
        <Note>{certification.note}</Note>
      </Card>
    </>
  )
}

const Pulse = () => (
  <>
    <span className="sr-only">Loading</span>
    <span aria-hidden="true" className="col-span-2 h-8 w-20 animate-pulse rounded-lg bg-hmm-subtle motion-reduce:animate-none" />
    <span aria-hidden="true" className="col-span-2 h-3 w-3/4 animate-pulse rounded bg-hmm-subtle motion-reduce:animate-none" />
  </>
)

export function ProfileCards({ delegations }: { delegations: Delegation[] | null }) {
  const cover = coverCard(delegations)
  return (
    // Sized by this column, not the window: the left panel takes a share of it.
    <section aria-label="Summary" className="@container min-w-0">
      <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2 @3xl:grid-cols-3">
        <Suspense
          fallback={
            <>
              <Card icon={CI.clubs} label="Clubs you oversee" delay={60} busy><Pulse /></Card>
              <Card icon={CI.cert} label="Network certification rate" delay={90} busy><Pulse /></Card>
            </>
          }
        >
          <NetworkCards />
        </Suspense>
        <Card icon={CI.user} label="Cover while away" delay={120} className="@lg:@max-3xl:col-span-2">
          <Figure>{cover.value}</Figure>
          <Note>{cover.note}</Note>
          <p className="col-span-2 m-0">
            <Link href="/super-admin/permissions/delegations" className={TEXT_LINK}>{cover.action}<span aria-hidden="true">→</span></Link>
          </p>
        </Card>
      </div>
    </section>
  )
}
