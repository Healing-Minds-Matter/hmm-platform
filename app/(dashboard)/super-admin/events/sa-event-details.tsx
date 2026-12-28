'use client'

// Event details in a side panel (portal redesign, Dec 2026, HMM-334). Opened
// by ?event=<id> in the address; closing goes back to the same calendar
// position (Story 6.1 AC4). Super Admins may edit and cancel any club's event
// (agreed change, CLAUDE.md). No promise that people are told about changes:
// there is no notification feature.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { ModalOverlay } from '@/components/modal-overlay'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { EYEBROW } from '@/components/hmm/ui'
import { cancelEventAction } from '@/actions/events'
import { formatOrgDate, formatOrgTime } from '@/lib/org-date'
import type { Registrant } from './event-detail-panel'
import { initials, placesTaken } from './sa-events-view'
import { DANGER, DateTile, EV_ICON, ICON_BTN, PRIMARY, SECONDARY, Svg, TypePill, longDate, shortDate, timeRange } from './sa-events-parts'
import type { SaSelectedEvent } from './sa-events-page'

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-[9px] border border-hmm-line bg-hmm-surface text-hmm-muted"><Svg className="h-[15px] w-[15px]">{icon}</Svg></span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-hmm-muted">{label}</dt>
        <dd className="m-0 break-words text-[13.5px] font-semibold text-hmm-ink">{children}</dd>
      </div>
    </div>
  )
}

const NotSpecified = () => <span className="font-medium text-hmm-muted">Not specified</span>
const BOX = 'm-0 flex flex-col gap-3 rounded-2xl border border-hmm-line bg-hmm-subtle px-4 py-3.5'

export function SaEventDetails({ event, closeHref, editHref }: { event: SaSelectedEvent; closeHref: string; editHref: string }) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const close = () => router.push(closeHref, { scroll: false })
  const manyClubs = event.is_all_clubs || event.club_names.length > 1

  return (
    <>
    <ModalOverlay onClose={close} variant="sheet" maxWidth={500}>
      <div className="flex h-full flex-col border-l border-hmm-line bg-hmm-surface font-[family-name:var(--font-inter)] text-hmm-ink shadow-[-24px_0_60px_-30px_rgba(2,12,27,.5)]">
        <div className="flex items-start gap-3.5 border-b border-hmm-line px-6 pb-[18px] pt-[22px] max-sm:px-4">
          <DateTile iso={event.starts_at} type={event.type} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h2 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[18px] font-bold! leading-[1.3] tracking-[-0.01em]! text-hmm-ink">{event.title}</h2>
            <span><TypePill type={event.type} description={event.type_description} /></span>
          </div>
          <button type="button" onClick={close} aria-label="Close" className={ICON_BTN}><Svg className="h-[19px] w-[19px]">{EV_ICON.x}</Svg></button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 max-sm:px-4">
          <dl className={BOX}>
            <Row icon={EV_ICON.cal} label="Date & time">
              {longDate(event.starts_at)}
              <span className="block text-[13px] font-medium text-hmm-ink-2">{timeRange(event.starts_at, event.ends_at)} (Sri Lanka time)</span>
            </Row>
            <Row icon={EV_ICON.pin} label="Venue">{event.venue || <NotSpecified />}</Row>
            {event.virtual_link && <Row icon={EV_ICON.send} label="Link">{event.virtual_link}</Row>}
          </dl>

          <dl className={BOX}>
            <Row icon={EV_ICON.club} label={manyClubs ? 'Clubs' : 'Club'}>
              {event.is_all_clubs ? 'All clubs' : event.club_names.length ? event.club_names.map(n => <span key={n} className="block">{n}</span>) : <NotSpecified />}
            </Row>
            <Row icon={EV_ICON.user} label="Facilitator">{event.facilitator || <NotSpecified />}</Row>
            <Row icon={EV_ICON.people} label="Maximum participants">{event.max_participants ? String(event.max_participants) : <NotSpecified />}</Row>
          </dl>

          {event.description && (
            <section aria-labelledby="ev-desc-h">
              <h3 id="ev-desc-h" className={`${EYEBROW} mb-2`}>Description</h3>
              <p className="m-0 whitespace-pre-wrap text-[13.5px] leading-[1.6] text-hmm-ink-2">{event.description}</p>
            </section>
          )}

          <Registrations max={event.max_participants} list={event.registrants} />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4">
          <button type="button" onClick={() => setConfirming(true)} className={DANGER}>Cancel event</button>
          <span className="flex-1" />
          <button type="button" onClick={close} className={SECONDARY}>Close</button>
          <Link href={editHref} className={PRIMARY}><Svg className="h-4 w-4">{EV_ICON.edit}</Svg>Edit event</Link>
        </div>
      </div>
    </ModalOverlay>

      {confirming && (
        <ConfirmDialog
          title="Cancel this event?"
          tone="danger"
          confirmLabel="Yes, cancel event"
          pendingLabel="Cancelling…"
          cancelLabel="Keep event"
          onConfirm={async () => {
            const fd = new FormData()
            fd.set('event_id', event.id)
            const result = await cancelEventAction(null, fd)
            return result?.success ? undefined : { error: result?.error ?? 'The event could not be cancelled. Please try again.' }
          }}
          onClose={() => setConfirming(false)}
          onDone={() => { setConfirming(false); close() }}
        >
          <p className="m-0"><b className="text-hmm-ink">{event.title}</b> · {shortDate(event.starts_at)}</p>
          <p className="m-0 mt-2">It will be removed from the calendar. This can’t be undone.</p>
        </ConfirmDialog>
      )}
    </>
  )
}

// Who registered: today's list (with the "(Champion)" marker). "{n} of {m}
// places taken" and the bar only when the event has a maximum and the list
// loaded; when it didn't load, say so rather than show a wrong number.
function Registrations({ max, list }: { max: number | null; list: Registrant[] | null }) {
  const places = placesTaken(max, list)
  return (
    <section aria-labelledby="ev-reg-h" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="ev-reg-h" className={EYEBROW}>People registered</h3>
        {list && (
          <span className="text-[11.5px] font-medium text-hmm-ink-2">
            {places ? `${places.taken} of ${places.max} places taken` : `${list.length} registered`}
          </span>
        )}
      </div>
      {places && (
        <div role="img" aria-label={`${places.percent}% of places taken`} className="h-1.5 overflow-hidden rounded-full bg-hmm-subtle">
          <i className="block h-full rounded-full bg-hmm-amber" style={{ width: `${places.percent}%` }} />
        </div>
      )}
      {list === null ? (
        <p role="alert" className="m-0 text-[13px] text-hmm-ink-2">We couldn’t load who has registered. Please refresh the page.</p>
      ) : list.length === 0 ? (
        <p className="m-0 text-[13px] text-hmm-muted">No one has registered yet.</p>
      ) : (
        <ul className="m-0 max-h-[260px] list-none overflow-auto rounded-xl border border-hmm-line p-0" tabIndex={0} aria-label="People registered">
          {list.map((r, i) => (
            <li key={r.user_id} className={`flex items-center gap-2.5 px-3 py-[9px] ${i ? 'border-t border-hmm-line' : ''}`}>
              <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-full bg-hmm-navy-soft text-[10.5px] font-bold text-hmm-navy">{initials(r.full_name)}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-[13px] font-semibold text-hmm-ink">{r.full_name}{r.role === 'champion' ? ' (Champion)' : ''}</b>
                <small className="truncate text-[12px] text-hmm-muted">{r.club_name ?? '—'}</small>
              </span>
              <small className="whitespace-nowrap text-right text-[11.5px] text-hmm-muted max-sm:whitespace-normal max-sm:max-w-[38%]">
                Registered {formatOrgDate(r.registered_at, { day: 'numeric', month: 'short', year: 'numeric' })}, {formatOrgTime(r.registered_at, { hour: 'numeric', minute: '2-digit' })}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
