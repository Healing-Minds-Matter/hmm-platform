'use client'

// Beside the Announcements list (HMM-476, HMM-480): the Gatekeeper app's
// Announcements screen, and the scheduled announcements coming up. Both use
// the announcements the page already loaded. Rules: app-preview.ts.

import { useState, type CSSProperties } from 'react'
import { formatOrgDate, formatOrgTime } from '@/lib/org-date'
import { EYEBROW } from '@/components/hmm/ui'
import { audienceShort, type AnnouncementRow } from './announcement-list'
import { DECK_SIZE, appFeed, appSender, appTimeAgo, comingUp } from './app-preview'
import { AppCard } from './app-preview-card'
import { RING, SECONDARY } from './announcement-parts'

const LIST_SHOWN = 3
const COMING_SHOWN = 5
const CARD = 'hmm-card hmm-rise flex min-w-0 flex-col gap-3 p-[18px] hover:transform-none! max-sm:p-4'

type ComingUpProps = {
  rows: AnnouncementRow[]
  now: Date
  onView: (id: string, from: HTMLElement | null) => void
  onShowScheduled: () => void
}

export function AnnouncementsSide(props: ComingUpProps) {
  return (
    <div className="grid min-w-0 items-start gap-5 md:max-xl:grid-cols-2">
      <PhonePreview rows={props.rows} now={props.now} />
      <ComingUp {...props} />
    </div>
  )
}

function PhonePreview({ rows, now }: { rows: AnnouncementRow[]; now: Date }) {
  const { deck, list } = appFeed(rows, now)
  const [picked, setPicked] = useState(0)
  const front = Math.min(picked, Math.max(deck.length - 1, 0))
  const card = (a: AnnouncementRow, pinned: boolean) => (
    <AppCard title={a.title} body={a.body} pinned={pinned} sender={appSender(a)} timeAgo={appTimeAgo(a.publish_date, now)} />
  )
  const more = list.length - LIST_SHOWN

  return (
    <section aria-labelledby="ann-app-h" className={CARD} style={{ '--d': '140ms' } as CSSProperties}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="ann-app-h" className={EYEBROW}>In the Gatekeeper app</h2>
        <span className="text-[12px] text-hmm-ink-2">Approximate</span>
      </div>
      <div className="mx-auto w-full max-w-[330px] rounded-[30px] bg-[#0b0f16] p-1">
        <div className="flex min-h-[380px] flex-col rounded-[26px] bg-[#f6f4f1] px-3.5 pb-5 pt-5 text-[#1b1c1a]">
          <p className="m-0 mb-3.5 text-[19px] font-bold">Announcements</p>
          {deck.length > 0 && (
            <div className="mb-3">
              <div className="relative pb-3">
                {deck.length > 2 && <i aria-hidden="true" className="absolute inset-x-5 bottom-0 h-10 rounded-2xl bg-[#8ba0b8]" />}
                {deck.length > 1 && <i aria-hidden="true" className="absolute inset-x-2.5 bottom-1.5 h-10 rounded-2xl bg-[#41648d]" />}
                <div aria-live="polite">{card(deck[front], true)}</div>
              </div>
              {deck.length > 1 && (
                <div className="flex justify-center">
                  {deck.map((a, i) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setPicked(i)}
                      aria-label={`Show pinned announcement ${i + 1} of ${deck.length}`}
                      aria-current={i === front}
                      // The phone is light in both modes, so its ring keeps the light-mode colour.
                      className={`grid h-6 w-6 place-items-center rounded-full ${RING} focus-visible:outline-offset-0! focus-visible:outline-[#1e4bb8]!`}
                    >
                      <i aria-hidden="true" className={`h-2 rounded-full ${i === front ? 'w-4 bg-[#b87700]' : 'w-2 bg-[#858585]'}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <p aria-hidden="true" className="m-0 mb-3 flex gap-1.5 text-[11px] font-medium">
            <span className="rounded-full bg-[#113a6a] px-3 py-1.5 text-white">All {deck.length + list.length}</span>
            <span className="rounded-full bg-white px-3 py-1.5 text-[#534434]">Unread</span>
            <span className="rounded-full bg-white px-3 py-1.5 text-[#534434]">Saved</span>
          </p>
          {list.length === 0 ? (
            <p className="m-0 mt-4 text-center text-[13px] text-[#6b6b6b]">No announcements yet.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {list.slice(0, LIST_SHOWN).map(a => <li key={a.id}>{card(a, false)}</li>)}
            </ul>
          )}
          {more > 0 && <p className="m-0 mt-3 text-center text-[12px] text-[#6b6b6b]">and {more} more below</p>}
        </div>
      </div>
      <p className="m-0 text-[12.5px] leading-[1.5] text-hmm-ink-2">
        The {DECK_SIZE} newest pinned announcements are a deck you swipe; older pinned ones move to the list.
        Announcements for specific clubs are left out here, as each Gatekeeper sees different ones.
      </p>
    </section>
  )
}

function ComingUp({ rows, now, onView, onShowScheduled }: ComingUpProps) {
  const next = comingUp(rows, now)
  return (
    <section aria-labelledby="ann-next-h" className={CARD} style={{ '--d': '200ms' } as CSSProperties}>
      <h2 id="ann-next-h" className={EYEBROW}>Coming up</h2>
      {next.length === 0 ? (
        <p className="m-0 text-[13px] text-hmm-ink-2">Nothing scheduled.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {next.slice(0, COMING_SHOWN).map(a => (
            <li key={a.id} className="border-t border-hmm-line py-1 first:border-t-0">
              <button
                type="button"
                onClick={e => onView(a.id, e.currentTarget)}
                aria-haspopup="dialog"
                className={`group flex w-full items-center gap-3 rounded-lg py-1.5 text-left ${RING}`}
              >
                <span className="flex h-11 w-11 flex-none flex-col items-center justify-center rounded-xl bg-hmm-amber-tint text-hmm-amber-ink">
                  <span className="text-[10.5px] font-semibold uppercase leading-none">{formatOrgDate(a.publish_date, { month: 'short' })}</span>
                  <b className="mt-0.5 text-[15px] leading-none">{formatOrgDate(a.publish_date, { day: 'numeric' })}</b>
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="truncate text-[13.5px] font-semibold text-hmm-ink group-hover:underline">{a.title}</b>
                  <span className="truncate text-[12px] text-hmm-ink-2">
                    {formatOrgTime(a.publish_date, { hour: 'numeric', minute: '2-digit' })} · {audienceShort(a)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {next.length > COMING_SHOWN && (
        <button type="button" onClick={onShowScheduled} className={`${SECONDARY} self-start`}>See all {next.length} scheduled</button>
      )}
    </section>
  )
}
