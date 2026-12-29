'use client'

// Champion Announcements list (Champion redesign 12), copied from the Super
// Admin list (super-admin/announcements/announcements-list.tsx) and the
// prototype. page.tsx loads what the Champion may read (the database decides)
// once; search, audience and the status tabs filter it here. The filters
// (q, audience, status) use router.replace with no scroll; opening a message
// (view=<id>) adds a history entry so Back closes it. Add New Announcement,
// Edit keeps today's link and check; Delete opens the "Delete this
// announcement?" box (redesign 13), from the card or the message panel.

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PageHeader } from '@/components/hmm/page-header'
import { ListToolbar } from '@/components/hmm/list-toolbar'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { EmptyState } from '@/components/hmm/list-states'
import { LoadErrorState } from '@/components/load-error'
import { EYEBROW, HI, Icon } from '@/components/hmm/ui'
import { formatOrgDate, formatOrgTime } from '@/lib/org-date'
import {
  AUDIENCE_FILTERS, AUDIENCE_FILTER_LABEL, BASE, TAB_LABEL, announcementTab, audienceText, comingUp, countsLine, filterAnnouncements,
  listHref, parseListParams, pinnedNow, shortDate, tabCounts, timeElapsedPct, whenLine,
  type AudienceFilter, type ChampionAnnouncement, type ListParams, type StatusFilter,
} from './announcement-list'
import { AI, ICON_BTN, PRIMARY, RING, RING_FIX, SECONDARY, Svg, Tags } from './announcement-parts'
import { ChampionDeleteDialog } from './delete-dialog'
import { AnnouncementViewPanel } from './announcement-view-panel'
import { announcementPlainText } from '@/lib/announcement-markdown'

const STATUS_TABS: StatusFilter[] = ['all', 'active', 'scheduled', 'drafts', 'expired']
const COMING_SHOWN = 5
const SIDE_CARD = 'hmm-card hmm-rise flex min-w-0 flex-col gap-3 p-[18px] hover:transform-none! max-sm:p-4'

type OnView = (id: string, from: HTMLElement | null) => void
type OnDelete = (a: ChampionAnnouncement) => void

export function AnnouncementsList({ rows, nowIso, canPublish, loadFailed = false }: {
  rows: ChampionAnnouncement[]
  nowIso: string
  /** The announcements couldn't be read: the list shows the error (HMM-631). */
  loadFailed?: boolean
  /** cert_can('publish_club_announcements'), as before. */
  canPublish: boolean
  /** cert_can('delete_announcements'), as before. */
}) {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const fromUrl = () => ({
    params: parseListParams({ q: sp.get('q'), audience: sp.get('audience'), status: sp.get('status') }),
    viewId: sp.get('view'),
  })
  const [ui, setUi] = useState(fromUrl)
  // The address changed from outside (Back/Forward, a link): follow it, but
  // only on the list's own address (not while the New / Edit pop-up is open).
  const urlKey = sp.toString()
  const [seenKey, setSeenKey] = useState(urlKey)
  if (pathname === BASE && urlKey !== seenKey) {
    setSeenKey(urlKey)
    setUi(fromUrl())
  }
  const { params, viewId } = ui
  // The server's clock, so the page and the browser agree on each status.
  const now = useMemo(() => new Date(nowIso), [nowIso])
  const shown = filterAnnouncements(rows, params, now)
  const counts = tabCounts(rows, now)
  const viewed = viewId ? rows.find(a => a.id === viewId) ?? null : null

  const listRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const pushed = useRef(false)
  const [deleting, setDeleting] = useState<ChampionAnnouncement | null>(null)
  const [notice, setNotice] = useState('')

  const setParams = (next: Partial<ListParams>) => {
    const p = { ...params, ...next }
    setUi({ params: p, viewId })
    router.replace(listHref(p, viewId), { scroll: false })
  }
  const clearFilters = () => {
    setParams({ q: '', audience: '', status: 'all' })
    // The Clear button goes away with the empty message; keep focus on the search box.
    setTimeout(() => cardRef.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus(), 0)
  }
  const showScheduled = () => {
    setParams({ q: '', audience: '', status: 'scheduled' })
    listRef.current?.focus()
  }
  const filtered = params.q !== '' || params.audience !== '' || params.status !== 'all'

  const openView: OnView = (id, from) => {
    opener.current = from
    pushed.current = true
    setUi({ params, viewId: id })
    router.push(listHref(params, id), { scroll: false })
  }
  const closeView = () => {
    setUi({ params, viewId: null })
    // Opened here: step back so Back/Forward stay tidy. From a shared link: drop the param.
    if (pushed.current) {
      pushed.current = false
      router.back()
    } else {
      router.replace(listHref(params), { scroll: false })
    }
  }

  // Back on the list from the New / Edit pop-up: put the screen's filters back
  // in the address if a change was still on its way (as on the Super Admin page).
  const wasOnList = useRef(pathname === BASE)
  useEffect(() => {
    const onList = pathname === BASE
    if (onList && !wasOnList.current) {
      const want = listHref(params, viewId)
      const have = listHref(parseListParams({ q: sp.get('q'), audience: sp.get('audience'), status: sp.get('status') }), sp.get('view'))
      if (want !== have) router.replace(want, { scroll: false })
    }
    wasOnList.current = onList
  }, [pathname, params, viewId, sp, router])

  // When the panel closes, focus goes back to what opened it.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (viewed) wasOpen.current = true
    else if (wasOpen.current) {
      wasOpen.current = false
      if (opener.current?.isConnected) opener.current.focus()
      opener.current = null
    }
  }, [viewed])

  function afterDelete() {
    const id = deleting?.id
    setDeleting(null)
    if (id && id === viewId) {
      opener.current = null
      closeView()
    }
    setNotice('Announcement deleted.')
    // The card that held the Delete button is gone; put focus on the list.
    setTimeout(() => listRef.current?.focus(), 0)
  }

  return (
    <div data-hmm-page className="flex min-w-0 flex-col gap-5 p-6 max-sm:p-4">
      <PageHeader
        section="Outreach"
        title="Announcements"
        intro={<>
          Platform-wide updates plus announcements for your club.
          {rows.length > 0 && ` ${countsLine(counts)}`}
        </>}
        actions={canPublish ? (
          // As before: only with the publish permission; same page and pop-up.
          <Link href={`${BASE}/new`} className={PRIMARY}>
            <Icon className="h-[17px] w-[17px]">{HI.plus}</Icon>Add New Announcement
          </Link>
        ) : undefined}
      />

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section ref={cardRef} aria-label="Announcement list" className={`hmm-card hmm-rise min-w-0 hover:transform-none! ${RING_FIX}`} style={{ '--d': '80ms' } as CSSProperties}>
          {/* A narrower search box, so the status buttons fit beside it at 1280px. */}
          <div className="sm:[&_label]:basis-[180px]!">
            <ListToolbar searchLabel="Search announcements" placeholder="Search announcements" query={params.q} onSearch={q => setParams({ q })}>
              <div role="group" aria-label="Announcement status" className="inline-flex gap-0.5 overflow-x-auto rounded-[9px] bg-hmm-subtle p-[3px] max-sm:basis-full!">
                {STATUS_TABS.map(t => {
                  const on = params.status === t
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={on}
                      onClick={() => !on && setParams({ status: t })}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 py-[5px] text-[12.5px] transition-colors ${RING} ${
                        on ? 'bg-hmm-glass-strong font-semibold text-hmm-ink shadow-[var(--hmm-shadow)]' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
                      }`}
                    >
                      {TAB_LABEL[t]}<em className="text-[11.5px] font-medium not-italic tabular-nums text-hmm-ink-2">{counts[t]}</em>
                    </button>
                  )
                })}
              </div>
              <ListDropdown
                label="Audience"
                icon={AI.people}
                heading
                showLabel={false}
                highlight={params.audience !== ''}
                value={params.audience}
                onChange={v => setParams({ audience: v as AudienceFilter | '' })}
                options={[
                  { value: '', label: 'All audiences', separator: true },
                  ...AUDIENCE_FILTERS.map(a => ({ value: a, label: AUDIENCE_FILTER_LABEL[a], count: rows.filter(r => r.audience === a).length })),
                ]}
              />
            </ListToolbar>
          </div>
          <div ref={listRef} tabIndex={-1} className="focus:outline-none">
            {loadFailed ? (
              <LoadErrorState onRetry={() => router.refresh()} />
            ) : rows.length === 0 ? (
              // The live wording; the link only with the publish permission (redesign 13).
              <EmptyState
                icon={AI.megaphone}
                title="No announcements yet."
                action={canPublish && <Link href={`${BASE}/new`} className={`rounded text-sm font-bold text-hmm-link hover:underline ${RING}`}>Create your first announcement →</Link>}
              />
            ) : shown.length === 0 ? (
              <EmptyState
                icon={AI.megaphone}
                title="No announcements match your filters."
                text="Try other words, another status or audience."
                action={filtered ? <button type="button" onClick={clearFilters} className={SECONDARY}>Clear filters</button> : undefined}
              />
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-[18px] max-sm:p-3" aria-label={`${shown.length} announcement${shown.length === 1 ? '' : 's'}`}>
                {shown.map(a => (
                  <li key={a.id}>
                    <AnnouncementCard a={a} now={now} onView={openView} onDelete={setDeleting} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {!loadFailed && (
          <div className="grid min-w-0 items-start gap-5 md:max-xl:grid-cols-2">
            <PinnedCard rows={pinnedNow(rows, now)} onView={openView} />
            <ComingUpCard rows={comingUp(rows, now)} onView={openView} onShowScheduled={showScheduled} />
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" className="sr-only">{notice}</p>

      {viewed && <AnnouncementViewPanel key={viewed.id} a={viewed} tab={announcementTab(viewed, now)} onClose={closeView} onDelete={() => setDeleting(viewed)} />}
      {deleting && <ChampionDeleteDialog announcement={deleting} onClose={() => setDeleting(null)} onDeleted={afterDelete} />}
    </div>
  )
}

function AnnouncementCard({ a, now, onView, onDelete }: { a: ChampionAnnouncement; now: Date; onView: OnView; onDelete: OnDelete }) {
  const tab = announcementTab(a, now)
  const pct = timeElapsedPct(a, now)
  const urgent = a.priority === 'urgent' && tab === 'active'
  return (
    <article
      className={`relative rounded-[18px] border bg-hmm-surface px-5 py-[18px] transition-[border-color,box-shadow] hover:border-hmm-line-strong hover:shadow-[0_12px_26px_-18px_rgba(15,23,42,.35)] max-sm:p-3.5 ${
        urgent ? 'border-hmm-err/40 shadow-[inset_3px_0_0_var(--hmm-err)]' : 'border-hmm-line'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <Tags a={a} tab={tab} />
        {/* Above the card-wide button, so these get their own clicks. */}
        <span className="relative z-10 -mr-2 -mt-1.5 flex flex-none items-start gap-1">
          <button type="button" onClick={e => onView(a.id, e.currentTarget)} aria-label={`View ${a.title}`} aria-haspopup="dialog" className={`${ICON_BTN} h-8! w-8!`}>
            <Svg>{AI.eye}</Svg>
          </button>
          {/* As before: Edit on the Champion's own announcements with the publish permission. */}
          {a.canManage && (
            <Link href={`${BASE}/${a.id}/edit`} aria-label={`Edit ${a.title}`} className={`${ICON_BTN} h-8! w-8!`}>
              <Svg>{AI.edit}</Svg>
            </Link>
          )}
          {/* Delete: their own, with the delete permission (the action's and the database's rule). */}
          {a.canDelete && (
            <button type="button" onClick={() => onDelete(a)} aria-label={`Delete ${a.title}`} aria-haspopup="dialog" className={`${ICON_BTN} h-8! w-8! hover:text-hmm-err`}>
              <Svg>{AI.trash}</Svg>
            </button>
          )}
        </span>
      </div>
      <h3 className="m-0 mb-1.5 mt-2.5 font-[family-name:var(--font-inter)]! text-[16.5px] font-bold! leading-[1.35] tracking-normal! text-hmm-ink">
        {/* The whole card opens the message: this button's hit area covers it. */}
        <button
          type="button"
          onClick={e => onView(a.id, e.currentTarget)}
          aria-haspopup="dialog"
          className="max-w-full text-left [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-[18px] after:content-[''] focus:outline-none focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-offset-2 focus-visible:after:outline-hmm-focus"
        >
          {a.title}
        </button>
      </h3>
      <p className="m-0 line-clamp-2 max-w-[720px] whitespace-pre-line break-words text-[13.5px] leading-[1.55] text-hmm-ink-2">{announcementPlainText(a.body)}</p>
      <div className="mt-3 flex flex-wrap gap-x-[18px] gap-y-1.5 text-[12.5px] text-hmm-ink-2">
        <span className="inline-flex min-w-0 items-center gap-1.5"><Svg className="h-3.5 w-3.5 flex-none text-hmm-muted">{AI.people}</Svg><span className="sr-only">Audience: </span>{audienceText(a)}</span>
        <span className="inline-flex items-center gap-1.5"><Svg className="h-3.5 w-3.5 flex-none text-hmm-muted">{AI.cal}</Svg>{whenLine(a, now)}</span>
      </div>
      {pct !== null && (
        <div aria-hidden="true" className="mt-3 h-1 max-w-[460px] overflow-hidden rounded bg-hmm-subtle">
          <i className="block h-full rounded bg-gradient-to-r from-[#14B8A6] to-[#2DD4BF]" style={{ width: `${pct}%` }} />
        </div>
      )}
    </article>
  )
}

function SideRow({ a, onView, tile, meta }: { a: ChampionAnnouncement; onView: OnView; tile: ReactNode; meta: string }) {
  return (
    <li className="border-t border-hmm-line py-1 first:border-t-0">
      <button type="button" onClick={e => onView(a.id, e.currentTarget)} aria-haspopup="dialog" className={`group flex w-full items-center gap-3 rounded-lg py-1.5 text-left ${RING}`}>
        {tile}
        <span className="flex min-w-0 flex-col gap-0.5">
          <b className="truncate text-[13.5px] font-semibold text-hmm-ink group-hover:underline">{a.title}</b>
          <span className="truncate text-[12px] text-hmm-ink-2">{meta}</span>
        </span>
      </button>
    </li>
  )
}

// Pinned and showing now (the prototype shows these in its phone preview, which isn't built).
function PinnedCard({ rows, onView }: { rows: ChampionAnnouncement[]; onView: OnView }) {
  return (
    <section aria-labelledby="ann-pin-h" className={SIDE_CARD} style={{ '--d': '140ms' } as CSSProperties}>
      <h2 id="ann-pin-h" className={EYEBROW}>Pinned</h2>
      {rows.length === 0 ? (
        <p className="m-0 text-[13px] text-hmm-ink-2">Nothing pinned.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map(a => (
            <SideRow
              key={a.id}
              a={a}
              onView={onView}
              tile={<span aria-hidden="true" className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-hmm-amber-tint text-hmm-amber-ink"><Svg className="h-5 w-5">{AI.pin}</Svg></span>}
              meta={`Published ${shortDate(a.publish_date)} · ${audienceText(a)}`}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

// Scheduled announcements the Champion can already read, soonest first.
function ComingUpCard({ rows, onView, onShowScheduled }: { rows: ChampionAnnouncement[]; onView: OnView; onShowScheduled: () => void }) {
  return (
    <section aria-labelledby="ann-next-h" className={SIDE_CARD} style={{ '--d': '200ms' } as CSSProperties}>
      <h2 id="ann-next-h" className={EYEBROW}>Coming up</h2>
      {rows.length === 0 ? (
        <p className="m-0 text-[13px] text-hmm-ink-2">Nothing is scheduled.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.slice(0, COMING_SHOWN).map(a => (
            <SideRow
              key={a.id}
              a={a}
              onView={onView}
              tile={
                <span aria-hidden="true" className="flex h-11 w-11 flex-none flex-col items-center justify-center rounded-xl bg-hmm-amber-tint text-hmm-amber-ink">
                  <span className="text-[10.5px] font-semibold uppercase leading-none">{formatOrgDate(a.publish_date, { month: 'short' })}</span>
                  <b className="mt-0.5 text-[15px] leading-none">{formatOrgDate(a.publish_date, { day: 'numeric' })}</b>
                </span>
              }
              meta={`${formatOrgDate(a.publish_date, { day: 'numeric', month: 'short' })}, ${formatOrgTime(a.publish_date, { hour: 'numeric', minute: '2-digit' })} · ${audienceText(a)}`}
            />
          ))}
        </ul>
      )}
      {rows.length > COMING_SHOWN && (
        <button type="button" onClick={onShowScheduled} className={`${SECONDARY} self-start`}>See all {rows.length} scheduled</button>
      )}
    </section>
  )
}
