// A sheet's form shown on a page of its own (opened directly or after a
// refresh): same body and footer, in a card. Portal redesign, HMM-346.

import type { ReactNode } from 'react'

export function FormCard({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section aria-labelledby="form-card-title" className="hmm-card mx-auto flex w-full max-w-[620px] flex-col overflow-hidden hover:transform-none!">
      <div className="border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-sm:px-4">
        <h2 id="form-card-title" className="m-0 font-[family-name:var(--font-inter)]! text-[18px] font-bold! tracking-[-0.01em]! text-hmm-ink">{title}</h2>
        {sub && <p className="m-0 mt-0.5 text-[12.5px] text-hmm-muted">{sub}</p>}
      </div>
      {children}
    </section>
  )
}
