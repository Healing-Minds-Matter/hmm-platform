// The placeholder shown straight away while the next Champion page loads
// (app/(dashboard)/champion/loading.tsx), in the Champion design: a title, a
// line, and a frosted card with a few rows. Super Admin keeps PageLoading
// (components/page-loading.tsx).
//
// It sits inside the portal's <main>, so the menu and top bar stay put. No
// data, no client JS: it has to render instantly.

import { DASHBOARD_TEXT } from '@/lib/champion/text'

const ROWS = 5
const BLOCK = 'hmm-skeleton block h-3.5 rounded-lg bg-hmm-subtle'

export function ChampionPageLoading() {
  return (
    <div
      data-hmm-page
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-[1760px] text-[14px] leading-normal text-hmm-ink px-7 pb-12 pt-7 max-[641px]:px-4"
    >
      <span className="sr-only">{DASHBOARD_TEXT.loading}</span>
      <div aria-hidden="true">
        <i className={`${BLOCK} h-[30px]! w-[min(320px,70%)]`} />
        <i className={`${BLOCK} mb-[22px] mt-3.5 w-[min(460px,90%)]`} />
        <section className="hmm-card flex flex-col px-[22px] py-5 max-[641px]:p-[18px]">
          <i className={`${BLOCK} mb-[22px] mt-3.5 w-[min(460px,90%)]`} />
          {Array.from({ length: ROWS }, (_, i) => (
            <div key={i} className="flex items-center gap-3.5 border-t border-hmm-line py-3.5">
              <i className={`${BLOCK} h-[38px]! w-[38px] flex-none rounded-full!`} />
              <i className={`${BLOCK} flex-1`} />
              <i className={`${BLOCK} w-[90px] flex-none`} />
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}
