// One announcement as the Gatekeeper app shows it (HMM-476, HMM-480): a navy
// card in the pinned deck, or a white card in the list. Always in the app's
// own colours (the app has no dark mode); the small grey text is a little
// darker than in the app so it stays readable here. Rules: app-preview.ts.

import type { ReactNode } from 'react'
import type { Priority } from './announcement-list'
import { appExcerpt, appReadingMinutes } from './app-preview'
import { AI, Svg } from './announcement-parts'

const BOOKMARK = <path d="M6 3h12v18l-6-4.5L6 21z" />

type CardProps = {
  title: string
  body: string
  pinned: boolean
  /** null = not known here, so left out. */
  sender: string | null
  timeAgo: string
}

function AppChip({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-[3px] text-[10px] font-bold tracking-[0.05em] ${className}`}>{children}</span>
}

export function AppCard({ title, body, pinned, sender, timeAgo }: CardProps) {
  if (pinned) {
    const minutes = appReadingMinutes(body)
    return (
      <div className="relative min-h-[132px] rounded-2xl bg-[#113a6a] p-4 text-left text-white">
        <div className="flex items-start justify-between">
          <AppChip className="bg-[#f4ac1e] text-[#2a1700]"><Svg className="h-2.5 w-2.5">{AI.pin}</Svg>PINNED</AppChip>
          <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-lg bg-white/20"><Svg className="h-3.5 w-3.5">{BOOKMARK}</Svg></span>
        </div>
        <p className="m-0 mt-2.5 line-clamp-2 break-words text-[16px] font-extrabold leading-[1.33]">{title}</p>
        <p className="m-0 mt-3 flex items-center gap-2 text-[11px] text-white/85">
          <span aria-hidden="true" className="grid h-6 w-6 flex-none place-items-center rounded-full bg-[#f4ac1e] text-[8px] font-bold text-[#2a1700]">HMM</span>
          <span>{[sender, timeAgo, minutes ? `${minutes} min read` : null].filter(Boolean).join(' · ')}</span>
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-white p-3.5 text-left shadow-[0_1px_2px_rgba(0,0,0,.08)]">
      <p className="m-0 flex items-center gap-1.5 text-[10.5px] text-[#6b6b6b]">
        <i aria-hidden="true" className="h-[7px] w-[7px] flex-none rounded-full bg-[#f4ac1e]" />
        {sender && <b className="font-bold tracking-[0.04em]">{sender}</b>}
        <span>{sender ? '· ' : ''}{timeAgo}</span>
        <Svg className="ml-auto h-3.5 w-3.5 flex-none">{BOOKMARK}</Svg>
      </p>
      <p className="m-0 line-clamp-2 break-words text-[14px] font-bold leading-[1.3] text-[#1b1c1a]">{title}</p>
      <p className="m-0 line-clamp-3 break-words text-[12px] leading-[1.5] text-[#6b6b6b]">{appExcerpt(body)}</p>
    </div>
  )
}

/** The card in the view panel and the form, with the label the app adds once it's opened. */
export function AppPreview({ visible, priority, ...card }: CardProps & {
  /** False for Champions only. */
  visible: boolean
  priority: Priority
}) {
  if (!visible) return <p className="m-0 text-[13px] text-hmm-ink-2">Gatekeepers won’t see this one: it’s for Champions only.</p>
  return (
    <div className="flex flex-col gap-2">
      <div className="max-w-[350px] rounded-2xl bg-[#f6f4f1] p-3 shadow-[inset_0_0_0_1px_var(--hmm-line-strong)]">
        <AppCard {...card} />
      </div>
      {priority !== 'standard' && (
        <p className="m-0 flex flex-wrap items-center gap-2 text-[12px] text-hmm-ink-2">
          Once opened, it also shows
          <AppChip className={priority === 'urgent' ? 'bg-[#fddede] text-[#ba1a1a]' : 'bg-[#dce1ff] text-[#1d2a7a]'}>
            {priority === 'urgent' ? 'URGENT' : 'MANDATORY'}
          </AppChip>
        </p>
      )}
      <small className="text-[12px] text-hmm-ink-2">Approximate. Line breaks can differ from phone to phone.</small>
    </div>
  )
}
