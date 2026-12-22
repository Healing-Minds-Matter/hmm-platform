'use client'

// Super Admin Resources list (portal redesign, Dec 2026, HMM-340; design: the
// prototype's Resources screen, its default List layout). page.tsx loads
// every resource once; the search, type buttons and category filter narrow
// them here, in memory, and the Published column header switches between
// newest and oldest first. All four are kept in the URL (today's names: q,
// type, category, sort), so a list can be shared, reloaded, and Back works.
// The screen updates straight away from local state; the URL follows through
// Next's router (as on the Announcements page).

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useRef, useState, type CSSProperties } from 'react'
import { PageHeader } from '@/components/hmm/page-header'
import { ListToolbar } from '@/components/hmm/list-toolbar'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { EmptyState, ErrorState } from '@/components/hmm/list-states'
import { ScrollTable } from '@/components/scroll-table'
import { PINNED_THEME, td, th } from '@/components/hmm/club-page-parts'
import { HI, Icon } from '@/components/hmm/ui'
import { LinkRow } from '@/app/(dashboard)/super-admin/clubs/[id]/link-row'
import { formatPublicationDate } from './publication-message'
import {
  BASE, TYPE_PLURAL, categoryOptions, countLine, filterResources, lengthLabel, listHref, parseListParams,
  resourceStatus, showingLine, typeCounts, type ListParams, type ResourceListRow, type TypeFilter,
} from './resource-list'
import { ICON_BTN, PRIMARY, PrivateStorageNote, RI, RING, RING_FIX, SECONDARY, StatusPill, Svg, TypeDot, TypeTile } from './resource-parts'

const TYPE_TABS: TypeFilter[] = ['', 'video', 'document', 'article']

export function ResourcesList({ rows, today, loadFailed }: { rows: ResourceListRow[]; today: string; loadFailed: boolean }) {
  const router = useRouter()
  const sp = useSearchParams()
  const fromUrl = () => parseListParams({ q: sp.get('q'), type: sp.get('type'), category: sp.get('category'), sort: sp.get('sort') })
  const [params, setLocal] = useState(fromUrl)
  // The URL changed from outside (Back/Forward, a link): follow it.
  const urlKey = sp.toString()
  const [seenKey, setSeenKey] = useState(urlKey)
  if (urlKey !== seenKey) {
    setSeenKey(urlKey)
    setLocal(fromUrl())
  }

  const cardRef = useRef<HTMLElement>(null)
  const shown = filterResources(rows, params)
  const counts = typeCounts(rows)
  const cats = categoryOptions(rows)

  const setParams = (next: Partial<ListParams>) => {
    const p = { ...params, ...next }
    setLocal(p)
    router.replace(listHref(p), { scroll: false })
  }
  const filtered = params.q !== '' || params.type !== '' || params.category !== ''
  const clearFilters = () => {
    setParams({ q: '', type: '', category: '' })
    // The Clear button goes away with the empty message; keep focus on the search box.
    setTimeout(() => cardRef.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus(), 0)
  }

  const addButton = (
    <Link href={`${BASE}/new`} className={PRIMARY}>
      <Icon className="h-[17px] w-[17px]">{HI.plus}</Icon>Add Resource
    </Link>
  )

  return (
    <div data-hmm-page className="flex min-w-0 flex-col gap-5 p-6 max-sm:p-4">
      <PageHeader
        section="Outreach"
        title="Learning Resources"
        intro={loadFailed ? 'Training guides, articles and clinical resources for Champions and Gatekeepers.' : countLine(rows)}
        actions={<>
          {/* Opens the full categories manager (add, rename, deactivate, delete), so not "Add New Category". */}
          <Link href={`${BASE}/categories`} className={SECONDARY}>
            <Svg>{RI.tag}</Svg>Manage categories
          </Link>
          {addButton}
        </>}
      />

      <section ref={cardRef} aria-label="Resource list" className={`hmm-card hmm-rise min-w-0 hover:transform-none! ${RING_FIX}`} style={{ '--d': '80ms' } as CSSProperties}>
        <ListToolbar searchLabel="Search resources by title" placeholder="Search resources by title" query={params.q} onSearch={q => setParams({ q })}>
          <div role="group" aria-label="Type" className="inline-flex gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px] max-sm:grid max-sm:w-full max-sm:grid-cols-2">
            {TYPE_TABS.map(t => {
              const on = params.type === t
              return (
                <button
                  key={t || 'all'}
                  type="button"
                  aria-pressed={on}
                  onClick={() => !on && setParams({ type: t })}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 py-[5px] text-[12.5px] transition-colors ${RING} ${
                    on ? 'bg-hmm-glass-strong font-semibold text-hmm-ink shadow-[var(--hmm-shadow)]' : 'font-medium text-hmm-ink-2 hover:text-hmm-ink'
                  }`}
                >
                  {TYPE_PLURAL[t]}
                  <em className="rounded-full bg-hmm-subtle px-1.5 text-[11.5px] font-semibold not-italic tabular-nums">{counts[t]}</em>
                </button>
              )
            })}
          </div>
          <ListDropdown
            label="Category"
            icon={RI.tag}
            heading
            highlight={params.category !== ''}
            value={params.category}
            onChange={v => setParams({ category: v })}
            options={[
              { value: '', label: 'All categories', separator: true },
              ...cats.map(c => ({ value: c.name, label: c.name, count: c.count })),
              // A category in the URL that no resource uses any more still shows as chosen.
              ...(params.category && !cats.some(c => c.name === params.category) ? [{ value: params.category, label: params.category, count: 0 }] : []),
            ]}
          />
        </ListToolbar>

        {loadFailed ? (
          <ErrorState title="We couldn’t load the resources" onRetry={() => router.refresh()} />
        ) : rows.length === 0 ? (
          <EmptyState icon={RI.book} title="No resources yet." text="Add one to share it with Champions and Gatekeepers." action={addButton} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={RI.book}
            title="No resources match your filters."
            text="Try another title, type or category."
            action={filtered ? <button type="button" onClick={clearFilters} className={SECONDARY}>Clear filters</button> : undefined}
          />
        ) : (
          <>
            <ResourceTable rows={shown} today={today} sort={params.sort} onSort={() => setParams({ sort: params.sort === 'newest' ? 'oldest' : 'newest' })} />
            <p className="m-0 border-t border-hmm-line px-[18px] py-3 text-[12.5px] text-hmm-muted max-sm:px-4" aria-live="polite">
              {showingLine(shown.length, rows.length, params.sort)}
            </p>
          </>
        )}
      </section>

      <PrivateStorageNote />
    </div>
  )
}

function ResourceTable({ rows, today, sort, onSort }: { rows: ResourceListRow[]; today: string; sort: 'newest' | 'oldest'; onSort: () => void }) {
  return (
    <ScrollTable label="Resources" minWidth={760} className={PINNED_THEME}>
      <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
        <caption className="sr-only">Resources, {sort === 'newest' ? 'newest' : 'oldest'} first. Select a title to open the resource.</caption>
        <thead>
          <tr>
            {/* A share of the width, so long titles truncate instead of widening the table. */}
            <th scope="col" className={`${th} w-[44%]`}>Resource</th>
            <th scope="col" className={th}>Type</th>
            <th scope="col" className={th}>Length</th>
            <th scope="col" className={th} aria-sort={sort === 'newest' ? 'descending' : 'ascending'}>
              <button
                type="button"
                onClick={onSort}
                className={`-mx-1 inline-flex items-center gap-1 rounded px-1 uppercase tracking-[0.08em] hover:text-hmm-ink ${RING}`}
              >
                Published
                <Svg className="h-3.5 w-3.5">{sort === 'newest' ? RI.sortDown : RI.sortUp}</Svg>
                <span className="sr-only">, {sort === 'newest' ? 'newest' : 'oldest'} first. Select to show {sort === 'newest' ? 'oldest' : 'newest'} first.</span>
              </button>
            </th>
            <th scope="col" className={th}>Status</th>
            <th scope="col" className={`${th} text-right!`}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const status = resourceStatus(r, today)
            const href = `${BASE}/${r.id}`
            const external = r.content_url ? /^https?:\/\//i.test(r.content_url) : false
            const openLabel = external ? 'Open link' : r.type === 'video' ? 'Open video' : 'Download file'
            return (
              <LinkRow key={r.id} href={href} className="cursor-pointer transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0">
                <th scope="row" className={`${td} text-left font-normal`}>
                  <span className="flex min-w-[220px] items-center gap-3">
                    <TypeTile type={r.type} />
                    {/* w-0 + flex-1: the title fills the column but never sets its width. */}
                    <span className="flex w-0 min-w-0 flex-1 flex-col">
                      <Link href={href} className={`truncate rounded font-semibold hover:underline ${RING}`} title={r.title}>{r.title}</Link>
                      <small className="truncate text-[12.5px] text-hmm-muted">{r.category?.trim() || 'No category'}</small>
                    </span>
                  </span>
                </th>
                <td className={td}><TypeDot type={r.type} /></td>
                <td className={`${td} whitespace-nowrap tabular-nums text-hmm-ink-2`}>{lengthLabel(r)}</td>
                <td className={`${td} whitespace-nowrap tabular-nums text-hmm-ink-2`}>
                  {/* A draft's stored date is only a placeholder until it is published. */}
                  {status === 'draft'
                    ? <><span aria-hidden="true">—</span><span className="sr-only">Not published</span></>
                    : formatPublicationDate(r.publication_date)}
                </td>
                <td className={td}><StatusPill status={status} /></td>
                <td className={`${td} text-right`}>
                  <span className="inline-flex gap-0.5">
                    <Link href={href} aria-label={`View ${r.title}`} className={`${ICON_BTN} h-8! w-8!`}><Svg>{RI.eye}</Svg></Link>
                    <Link href={`${BASE}/${r.id}/edit`} aria-label={`Edit ${r.title}`} className={`${ICON_BTN} h-8! w-8!`}><Svg>{RI.edit}</Svg></Link>
                    {r.link && (
                      <a href={r.link} target="_blank" rel="noopener noreferrer" aria-label={`${openLabel}: ${r.title} (opens in a new tab)`} title={openLabel} className={`${ICON_BTN} h-8! w-8!`}>
                        <Svg>{external ? RI.ext : RI.download}</Svg>
                      </a>
                    )}
                  </span>
                </td>
              </LinkRow>
            )
          })}
        </tbody>
      </table>
    </ScrollTable>
  )
}
