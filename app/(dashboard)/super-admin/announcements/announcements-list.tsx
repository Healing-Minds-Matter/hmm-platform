'use client'

// Super Admin Announcements list (portal redesign, Dec 2026, HMM-337; design:
// the prototype's Announcements screen). page.tsx loads every announcement
// once; search, audience and the status tabs filter them here, in memory.
// The filters (q, audience, status) and the open view panel (view=<id>) are
// kept in the URL so a list can be shared, reloaded, and Back closes the
// panel. The URL is changed through Next's router, never history.pushState /
// replaceState directly: those left the router out of step, and the next
// server call from the Edit sheet (the recipient count) then made Next fall
// back to a full page load. The screen updates straight away from local
// state; the URL follows.

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { PageHeader } from '@/components/hmm/page-header'
import { ListToolbar } from '@/components/hmm/list-toolbar'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { TabBar, TabPanel } from '@/components/hmm/tab-bar'
import { EmptyState, ErrorState } from '@/components/hmm/list-states'
import { HI, Icon } from '@/components/hmm/ui'
import {
  AUDIENCE_NAME, TAB_LABEL, announcementTab, audienceShort, filterAnnouncements, listHref, parseListParams,
  tabCounts, timeElapsedPct, type AnnouncementRow, type Audience, type ListParams, type StatusFilter,
} from './announcement-list'
import { AI, ICON_BTN, PRIMARY, RING_FIX, SECONDARY, Svg, Tags, shortDate } from './announcement-parts'
import { AnnouncementViewPanel } from './announcement-view-panel'
import { AnnouncementsSide } from './announcements-side'
import { DeleteAnnouncementDialog } from './delete-announcement-dialog'
import { announcementPlainText } from '@/lib/announcement-markdown'

const BASE = '/super-admin/announcements'
const STATUS_TABS: StatusFilter[] = ['all', 'active', 'scheduled', 'drafts', 'expired']
const AUDIENCES: Audience[] = ['all', 'champions', 'gatekeepers', 'specific_clubs']

export function AnnouncementsList({ rows, nowIso, loadFailed }: { rows: AnnouncementRow[]; nowIso: string; loadFailed: boolean }) {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const fromUrl = () => ({
    params: parseListParams({ q: sp.get('q'), audience: sp.get('audience'), status: sp.get('status') }),
    viewId: sp.get('view'),
  })
  const [ui, setUi] = useState(fromUrl)
  // The URL changed from outside (Back/Forward, a link): follow it. Only on
  // the list's own address: while the Edit or New sheet is open the address is
  // /announcements/<id>/edit (or /new) with no filters, and the list behind the
  // sheet keeps the filters it had (HMM-481).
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
  const pinned = rows.filter(a => a.is_pinned && announcementTab(a, now) === 'active').length

  const [deleting, setDeleting] = useState<AnnouncementRow | null>(null)
  const [notice, setNotice] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const pushed = useRef(false)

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

  const openView = (id: string, from: HTMLElement | null) => {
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

  // Back on the list from the Edit/New sheet: a filter change still on its way
  // to the URL (the router takes a few seconds) is dropped when the sheet's own
  // navigation starts, so the URL can come back older than the screen. Put the
  // screen's filters back in the URL (HMM-481). Back/Forward on the list itself
  // is followed above, not undone here.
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

  // When the panel closes (×, Escape, the dimmed page, Back), focus goes back to what opened it.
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
          Broadcast updates to Champions and Gatekeepers.
          {pinned > 0 && (
            <span className="mt-1 block text-[12.5px] text-hmm-muted">
              {pinned} pinned and showing{pinned > 3 ? ' — the Gatekeeper mobile app only features the 3 most recent' : ''}.
            </span>
          )}
        </>}
        actions={
          <Link href={`${BASE}/new`} className={PRIMARY}>
            <Icon className="h-[17px] w-[17px]">{HI.plus}</Icon>New Announcement
          </Link>
        }
      />

      {/* The phone preview and Coming up sit beside the list, or under it on smaller screens. */}
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section ref={cardRef} aria-label="Announcement list" className={`hmm-card hmm-rise min-w-0 hover:transform-none! ${RING_FIX}`} style={{ '--d': '80ms' } as CSSProperties}>
        <ListToolbar searchLabel="Search announcements by title" placeholder="Search by title" query={params.q} onSearch={q => setParams({ q })}>
          <ListDropdown
            label="Audience"
            icon={AI.people}
            heading
            highlight={params.audience !== ''}
            value={params.audience}
            onChange={v => setParams({ audience: v as Audience | '' })}
            options={[
              { value: '', label: 'All audiences', separator: true },
              ...AUDIENCES.map(a => ({ value: a, label: AUDIENCE_NAME[a], count: rows.filter(r => r.audience === a).length })),
            ]}
          />
        </ListToolbar>
        <TabBar
          label="Announcement status"
          idBase="ann"
          tabs={STATUS_TABS.map(t => ({ id: t, label: TAB_LABEL[t], count: counts[t] }))}
          value={params.status}
          onChange={t => setParams({ status: t as StatusFilter })}
        />
        <TabPanel idBase="ann" value={params.status}>
          <div ref={listRef} tabIndex={-1} className="focus:outline-none">
            {loadFailed ? (
              <ErrorState title="We couldn’t load the announcements" onRetry={() => router.refresh()} />
            ) : rows.length === 0 ? (
              <EmptyState
                icon={AI.megaphone}
                title="No announcements yet"
                text="Create one to share news with Champions and Gatekeepers."
                action={<Link href={`${BASE}/new`} className={PRIMARY}><Icon className="h-4 w-4">{HI.plus}</Icon>New Announcement</Link>}
              />
            ) : shown.length === 0 ? (
              <EmptyState
                icon={AI.megaphone}
                title="No announcements match your filters."
                text="Try another title, status or audience."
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
        </TabPanel>
      </section>
      {!loadFailed && <AnnouncementsSide rows={rows} now={now} onView={openView} onShowScheduled={showScheduled} />}
      </div>

      <p role="status" aria-live="polite" className="sr-only">{notice}</p>

      {viewed && (
        <AnnouncementViewPanel
          key={viewed.id}
          a={viewed}
          tab={announcementTab(viewed, now)}
          now={now}
          onClose={closeView}
          onDelete={() => setDeleting(viewed)}
        />
      )}
      {deleting && <DeleteAnnouncementDialog announcement={deleting} onClose={() => setDeleting(null)} onDeleted={afterDelete} />}
    </div>
  )
}

function AnnouncementCard({ a, now, onView, onDelete }: {
  a: AnnouncementRow
  now: Date
  onView: (id: string, from: HTMLElement | null) => void
  onDelete: (a: AnnouncementRow) => void
}) {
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
        <span className="relative z-10 -mr-2 -mt-1.5 flex flex-none gap-0.5">
          <button type="button" onClick={e => onView(a.id, e.currentTarget)} aria-label={`View ${a.title}`} aria-haspopup="dialog" className={`${ICON_BTN} h-8! w-8!`}>
            <Svg>{AI.eye}</Svg>
          </button>
          <Link href={`${BASE}/${a.id}/edit`} aria-label={`Edit ${a.title}`} className={`${ICON_BTN} h-8! w-8!`}>
            <Svg>{AI.edit}</Svg>
          </Link>
          <button type="button" onClick={() => onDelete(a)} aria-label={`Delete ${a.title}`} aria-haspopup="dialog" className={`${ICON_BTN} h-8! w-8! hover:text-hmm-err`}>
            <Svg>{AI.trash}</Svg>
          </button>
        </span>
      </div>
      <h3 className="m-0 mb-1.5 mt-2.5 font-[family-name:var(--font-inter)]! text-[16.5px] font-bold! leading-[1.35] tracking-normal! text-hmm-ink">
        {/* The whole card opens the view panel: this button's hit area covers it. */}
        <button
          type="button"
          onClick={e => onView(a.id, e.currentTarget)}
          aria-haspopup="dialog"
          className="break-words text-left after:absolute after:inset-0 after:rounded-[18px] after:content-[''] focus:outline-none focus-visible:after:outline-2 focus-visible:after:outline-solid focus-visible:after:outline-offset-2 focus-visible:after:outline-hmm-focus"
        >
          {a.title}
        </button>
      </h3>
      <p className="m-0 line-clamp-2 max-w-[720px] whitespace-pre-line break-words text-[13.5px] leading-[1.55] text-hmm-ink-2">{announcementPlainText(a.body)}</p>
      <div className="mt-3 flex flex-wrap gap-x-[18px] gap-y-1.5 text-[12.5px] text-hmm-ink-2">
        <span className="inline-flex min-w-0 items-center gap-1.5"><Svg className="h-3.5 w-3.5 flex-none text-hmm-muted">{AI.people}</Svg><span className="sr-only">Audience: </span>{audienceShort(a)}</span>
        <span className="inline-flex items-center gap-1.5">
          <Svg className="h-3.5 w-3.5 flex-none text-hmm-muted">{AI.cal}</Svg>
          <span className="sr-only">Shows from </span>{shortDate(a.publish_date)}
          <span aria-hidden="true">→</span><span className="sr-only">until</span>
          {a.expiry_date ? shortDate(a.expiry_date) : 'no end date'}
        </span>
      </div>
      {pct !== null && (
        <div aria-hidden="true" className="mt-3 h-1 max-w-[460px] overflow-hidden rounded bg-hmm-subtle">
          <i className="block h-full rounded bg-gradient-to-r from-[#14B8A6] to-[#2DD4BF]" style={{ width: `${pct}%` }} />
        </div>
      )}
    </article>
  )
}
