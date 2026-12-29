// HMM-555: the "Page not found" message, in the HMM look (light and dark via
// the --hmm-* colours), with a way back. Used inside both portals (so the
// menu stays) and by the root not-found page. No client JS.

import Link from 'next/link'

export function NotFoundPanel({ homeHref, homeLabel, tabTitle = 'Page not found — HMM Platform' }: { homeHref: string; homeLabel: string; tabTitle?: string }) {
  return (
    <div data-hmm-page className="mx-auto flex w-full max-w-[640px] flex-col px-7 py-16 text-center max-[641px]:px-4 max-[641px]:py-10">
      <section className="hmm-card flex flex-col items-center px-8 py-10 max-[641px]:px-5 max-[641px]:py-8">
        {/* React puts this in the page head: the tab names the page, not just "HMM Platform". */}
        <title>{tabTitle}</title>
        <p className="text-[12px] font-bold uppercase tracking-[.08em] text-hmm-ink-2">Error 404</p>
        <h1 className="mt-2 text-[24px] font-bold leading-tight text-hmm-ink">Page not found</h1>
        <p className="mt-3 max-w-[440px] text-[14px] leading-relaxed text-hmm-ink-2">
          This page doesn’t exist, or you don’t have access to it. Check the address, or go back to your dashboard.
        </p>
        <Link
          href={homeHref}
          className="mt-6 inline-flex h-10 items-center rounded-xl bg-hmm-amber px-5 text-[14px] font-bold text-hmm-on-amber hover:bg-hmm-amber-hover focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus"
        >
          {homeLabel}
        </Link>
      </section>
    </div>
  )
}
