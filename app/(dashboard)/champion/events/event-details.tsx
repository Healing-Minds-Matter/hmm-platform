'use client'

// The Champion's event panel (redesign task 11): the Super Admin side panel's
// look (sa-event-details.tsx) with today's Champion content and wording
// (super-admin/events/event-detail-panel.tsx, which the Champion used until
// now). Opened by ?event=<id>; closing goes back to the same calendar
// position. "Edit Event" and "Cancel Event" only when the Champion may manage
// the event (events they created for their own club alone, canManageEvent);
// the server action and the database check the same again.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { ModalOverlay } from '@/components/modal-overlay'
import { ConfirmDialog } from '@/components/hmm/confirm-dialog'
import { EYEBROW } from '@/components/hmm/ui'
import { cancelEventAction } from '@/actions/events'
import { formatOrgDate, formatOrgTime } from '@/lib/org-date'
import type { ChampionSelectedEvent } from './events-page'
import { DANGER, DateTile, EV_ICON, ICON_BTN, PRIMARY, SECONDARY, Svg, TypePill, shortDate } from './events-parts'

export const CANCEL_FAILED = 'The event could not be cancelled. Please try again.'

// Today's wording: the full date, then the time (Sri Lanka time).
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
export function eventDateLine(startsAt: string): string {
  return formatOrgDate(startsAt, { dateStyle: 'full' })
}
export function eventTimeLine(startsAt: string, endsAt: string | null): string {
  return endsAt ? `${formatOrgTime(startsAt, TIME)} – ${formatOrgTime(endsAt, TIME)}` : formatOrgTime(startsAt, TIME)
}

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

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

const NotSpecified = () => <span className="font-medium text-hmm-muted">Not specified</span>
const BOX = 'm-0 flex flex-col gap-3 rounded-2xl border border-hmm-line bg-hmm-subtle px-4 py-3.5'

export function ChampionEventDetails({ event, closeHref, editHref }: { event: ChampionSelectedEvent; closeHref: string; editHref?: string }) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const close = () => router.push(closeHref, { scroll: false })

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
              <Row icon={EV_ICON.cal} label="Date & Time">
                {eventDateLine(event.starts_at)}
                <span className="block text-[13px] font-medium text-hmm-ink-2">{eventTimeLine(event.starts_at, event.ends_at)}</span>
              </Row>
              <Row icon={EV_ICON.pin} label="Venue">{event.venue || <NotSpecified />}</Row>
              {event.virtual_link && (
                <Row icon={EV_ICON.send} label="Link">
                  {/^https?:\/\//i.test(event.virtual_link) ? (
                    // As in the prototype: a web address opens in a new tab; anything else (e.g. "Zoom #842-109") stays text.
                    <a href={event.virtual_link} target="_blank" rel="noopener noreferrer" className="rounded font-semibold text-hmm-link underline underline-offset-2 [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-link focus-visible:outline-solid">
                      {event.virtual_link}<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : event.virtual_link}
                </Row>
              )}
            </dl>

            <dl className={BOX}>
              <Row icon={EV_ICON.club} label="Clubs">{event.club_name}</Row>
              <Row icon={EV_ICON.user} label="Facilitator">{event.facilitator || <NotSpecified />}</Row>
              <Row icon={EV_ICON.people} label="Maximum Participants">{event.max_participants ? String(event.max_participants) : <NotSpecified />}</Row>
            </dl>

            {event.description && (
              <section aria-labelledby="ev-desc-h">
                <h3 id="ev-desc-h" className={`${EYEBROW} mb-2`}>Description</h3>
                <p className="m-0 whitespace-pre-wrap text-[13.5px] leading-[1.6] text-hmm-ink-2">{event.description}</p>
              </section>
            )}

            <Registrations list={event.registrants} max={event.max_participants} />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-hmm-line px-6 py-4 max-sm:px-4">
            {editHref ? (
              <button type="button" onClick={() => setConfirming(true)} className={DANGER}>Cancel Event</button>
            ) : (
              // As in the prototype: events the Champion can't change say so.
              <span className="inline-flex items-center gap-1.5 text-[13px] text-hmm-muted">
                <Svg className="h-4 w-4 flex-none">{EV_ICON.eye}</Svg>View only
              </span>
            )}
            <span className="flex-1" />
            <button type="button" onClick={close} className={SECONDARY}>Close</button>
            {editHref && <Link href={editHref} className={PRIMARY}><Svg className="h-4 w-4">{EV_ICON.edit}</Svg>Edit Event</Link>}
          </div>
        </div>
      </ModalOverlay>

      {confirming && (
        <ConfirmDialog
          title="Cancel this event?"
          tone="danger"
          confirmLabel="Yes, Cancel Event"
          pendingLabel="Cancelling…"
          cancelLabel="No"
          onConfirm={async () => {
            const fd = new FormData()
            fd.set('event_id', event.id)
            const result = await cancelEventAction(null, fd)
            return result?.success ? undefined : { error: result?.error ?? CANCEL_FAILED }
          }}
          onClose={() => setConfirming(false)}
          onDone={() => { setConfirming(false); close() }}
        >
          <p className="m-0"><b className="text-hmm-ink">{event.title}</b> · {shortDate(event.starts_at)}</p>
          <p className="m-0 mt-1.5">It disappears from the calendar for everyone.</p>
        </ConfirmDialog>
      )}
    </>
  )
}

// Today's list: people from the Champion's own club only (the database
// function returns just those), with the "(Champion)" marker.
// With a maximum set, "n / max" and a small bar, as in the prototype; the
// count is of the Champion's own club, the only registrations they see.
function Registrations({ list, max }: { list: ChampionSelectedEvent['registrants']; max: number | null }) {
  const n = list.length
  const pct = max ? Math.min(100, Math.round((n / max) * 100)) : 0
  return (
    <section aria-labelledby="ev-reg-h" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="ev-reg-h" className={EYEBROW}>Registrations ({n}) — people from your club</h3>
        {max ? <span className="flex-none text-[11.5px] font-medium tabular-nums text-hmm-ink-2"><span className="sr-only">Registered from your club: </span>{n} / {max}</span> : null}
      </div>
      {max && n > 0 ? (
        <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-hmm-subtle">
          <i className="block h-full rounded-full bg-hmm-amber" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      {list.length === 0 ? (
        <p className="m-0 text-[13px] text-hmm-muted">No one from your club has registered yet.</p>
      ) : (
        <ul className="m-0 max-h-[260px] list-none overflow-auto rounded-xl border border-hmm-line p-0" tabIndex={0} aria-label="People registered for this event">
          {list.map((r, i) => (
            <li key={r.user_id} className={`flex items-center gap-2.5 px-3 py-[9px] ${i ? 'border-t border-hmm-line' : ''}`}>
              <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-full bg-hmm-navy-soft text-[10.5px] font-bold text-hmm-navy">{initials(r.full_name)}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-[13px] font-semibold text-hmm-ink">{r.full_name}{r.role === 'champion' ? ' (Champion)' : ''}</b>
                <small className="truncate text-[12px] text-hmm-muted">{r.club_name ?? '—'}</small>
              </span>
              <small className="whitespace-nowrap text-right text-[11.5px] text-hmm-muted max-sm:max-w-[38%] max-sm:whitespace-normal">
                {formatOrgDate(r.registered_at, { dateStyle: 'medium' })}, {formatOrgTime(r.registered_at, { hour: 'numeric', minute: '2-digit' })}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
