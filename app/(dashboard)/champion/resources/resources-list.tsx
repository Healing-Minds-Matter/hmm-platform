'use client'

// Champion Learning Resources list (Champion redesign 14; design: the
// prototype's Resources page; pattern: the Super Admin Resources list).
// Read only: no add, edit or delete. page.tsx loads every resource the
// Champion can read once; the search, type buttons, category and sort narrow
// and order them here, and the List / Cards switch picks the layout. All five
// are kept in the URL (q, type, category, sort as before, plus view) with
// router.replace, so a list can be shared and reloaded without filling the
// browser history. The screen updates straight away from local state.

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useRef, useState, type CSSProperties } from 'react'
import { HmmPage, PageHeader } from '@/components/hmm/page-header'
import { ListToolbar } from '@/components/hmm/list-toolbar'
import { ListDropdown } from '@/components/hmm/list-dropdown'
import { EmptyState, ErrorState } from '@/components/hmm/list-states'
import { BTN_SECONDARY } from '@/components/hmm/ui'
import { ScrollTable } from '@/components/scroll-table'
import { PINNED_THEME, td, th } from '@/components/hmm/club-page-parts'
import { LinkRow } from './link-row'
import {
  BASE, TYPE_PLURAL, categoryOptions, filterResources, formatDate, formatLabel, listHref, parseListParams,
  showingLine, typeCounts, typeLabel, type ChampionResource, type ListParams, type TypeFilter, type ViewMode,
} from './resource-list'
import { ICON_BTN, OpenLink, RI, RING, RING_FIX, ResourcePicture, SMALL_BTN, Svg, TypeDot, TypeRing, TypeTile } from './resource-parts'

const TYPE_TABS: TypeFilter[] = ['', 'video', 'document', 'article']
const SECONDARY = `${BTN_SECONDARY} focus-visible:outline-solid`
const CATEGORY_MENU_ALIGN = 'lg:[&>[role=listbox]]:left-auto lg:[&>[role=listbox]]:right-0'

export function ResourcesList({ rows, loadFailed = false }: { rows: ChampionResource[]; loadFailed?: boolean }) {
  const router = useRouter()
  const sp = useSearchParams()
  const fromUrl = () => parseListParams({ q: sp.get('q'), type: sp.get('type'), category: sp.get('category'), sort: sp.get('sort'), view: sp.get('view') })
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

  return (
    <HmmPage>
      <PageHeader section="Outreach" title="Learning Resources" intro="Training guides, articles, and clinical resources published by Super Admin." />

      <section ref={cardRef} aria-label="Resource list" className={`hmm-card hmm-rise min-w-0 hover:transform-none! ${RING_FIX}`} style={{ '--d': '80ms' } as CSSProperties}>
        <ListToolbar searchLabel="Search resources by title, topic, or keyword" placeholder="Search resources by title, topic, or keyword..." query={params.q} onSearch={q => setParams({ q })}>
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
            showLabel={false}
            // From lg (sidebar shown) the menu opens from the button's right edge:
            // Category often ends a toolbar row there, and a left-aligned 280 px
            // menu ran off the screen and scrolled the page sideways (QA, 1280 px).
            // Below lg it can start a row at the left edge, so it opens rightwards.
            className={CATEGORY_MENU_ALIGN}
            highlight={params.category !== ''}
            value={params.category}
            onChange={v => setParams({ category: v })}
            options={[
              { value: '', label: 'All Categories', separator: true },
              ...cats.map(c => ({ value: c.name, label: c.name, count: c.count })),
              // A category in the URL that no resource uses any more still shows as chosen.
              ...(params.category && !cats.some(c => c.name === params.category) ? [{ value: params.category, label: params.category, count: 0 }] : []),
            ]}
          />
          <ListDropdown
            label="Sort"
            icon={RI.sort}
            showLabel={false}
            value={params.sort}
            onChange={v => setParams({ sort: v === 'oldest' ? 'oldest' : 'newest' })}
            options={[{ value: 'newest', label: 'Newest First' }, { value: 'oldest', label: 'Oldest First' }]}
          />
          <ViewSwitch view={params.view} onChange={view => setParams({ view })} />
        </ListToolbar>

        {/* As on the Super Admin list: a failed load is not shown as an empty library. */}
        {loadFailed ? (
          <ErrorState title="We couldn’t load the resources" onRetry={() => router.refresh()} />
        ) : rows.length === 0 ? (
          <EmptyState icon={RI.book} title="No resources available yet." />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={RI.book}
            title="No resources match your filters."
            action={filtered ? <button type="button" onClick={clearFilters} className={SECONDARY}>Clear filters</button> : undefined}
          />
        ) : (
          <>
            {params.view === 'cards' ? <ResourceCards rows={shown} /> : <ResourceTable rows={shown} sort={params.sort} />}
            <p className="m-0 flex flex-wrap justify-between gap-2 border-t border-hmm-line px-[18px] py-3 text-[12.5px] text-hmm-muted max-sm:px-4" aria-live="polite">
              <span>{showingLine(shown.length, rows.length)}</span>
              <span>{params.sort === 'oldest' ? 'Oldest First' : 'Newest First'}</span>
            </p>
          </>
        )}
      </section>
    </HmmPage>
  )
}

function ViewSwitch({ view, onChange }: { view: ViewMode; onChange: (v: ViewMode) => void }) {
  const opts: { v: ViewMode; label: string; icon: React.ReactNode }[] = [
    { v: 'list', label: 'List view', icon: RI.list },
    { v: 'cards', label: 'Card view', icon: RI.cards },
  ]
  return (
    <div role="group" aria-label="Layout" className="inline-flex gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px] max-sm:flex-none!">
      {opts.map(o => {
        const on = view === o.v
        return (
          <button
            key={o.v}
            type="button"
            aria-pressed={on}
            aria-label={o.label}
            title={o.label}
            onClick={() => !on && onChange(o.v)}
            className={`grid h-[30px] w-[34px] place-items-center rounded-[7px] transition-colors ${RING} ${on ? 'bg-hmm-glass-strong text-hmm-ink shadow-[var(--hmm-shadow)]' : 'text-hmm-ink-2 hover:text-hmm-ink'}`}
          >
            <Svg>{o.icon}</Svg>
          </button>
        )
      })}
    </div>
  )
}

function ResourceTable({ rows, sort }: { rows: ChampionResource[]; sort: 'newest' | 'oldest' }) {
  return (
    <ScrollTable label="Resources" minWidth={720} className={PINNED_THEME}>
      <table className="w-full border-collapse text-[13.5px] text-hmm-ink">
        <caption className="sr-only">Resources, {sort === 'oldest' ? 'oldest' : 'newest'} first. Select a title to open the resource.</caption>
        <thead>
          <tr>
            {/* A share of the width, so long titles truncate instead of widening the table. */}
            <th scope="col" className={`${th} w-[46%]`}>Resource</th>
            <th scope="col" className={th}>Type</th>
            <th scope="col" className={th}>Format</th>
            <th scope="col" className={th}>Published</th>
            <th scope="col" className={`${th} text-right!`}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const href = `${BASE}/${r.id}`
            return (
              <LinkRow key={r.id} href={href} className="cursor-pointer transition-colors hover:bg-hmm-subtle [&:last-child>*]:border-b-0">
                <th scope="row" className={`${td} text-left font-normal`}>
                  <span className="flex min-w-[220px] items-center gap-3">
                    <TypeRing type={r.type} />
                    {/* w-0 + flex-1: the title fills the column but never sets its width. */}
                    <span className="flex w-0 min-w-0 flex-1 flex-col">
                      <Link href={href} className={`truncate rounded font-semibold hover:underline ${RING}`} title={r.title}>{r.title}</Link>
                      {r.category?.trim() && <small className="truncate text-[12.5px] text-hmm-muted">{r.category.trim()}</small>}
                    </span>
                  </span>
                </th>
                <td className={td}><TypeDot type={r.type} /></td>
                <td className={`${td} whitespace-nowrap text-hmm-ink-2`}>{formatLabel(r)}</td>
                <td className={`${td} whitespace-nowrap tabular-nums text-hmm-ink-2`}>{formatDate(r.publication_date)}</td>
                <td className={`${td} text-right`}>
                  <span className="inline-flex gap-0.5">
                    <Link href={href} aria-label={`View: ${r.title}`} title="View" className={`${ICON_BTN} h-8! w-8!`}><Svg>{RI.eye}</Svg></Link>
                    <OpenLink r={r} icon />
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

function ResourceCards({ rows }: { rows: ChampionResource[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-4 p-[18px] sm:grid-cols-2 xl:grid-cols-3 max-sm:p-4">
      {rows.map(r => {
        const href = `${BASE}/${r.id}`
        return (
          <li key={r.id} className="flex min-w-0 flex-col overflow-hidden rounded-[16px] border border-hmm-line bg-hmm-glass-strong">
            <ResourcePicture r={r} />
            <div className="flex flex-1 flex-col gap-2 p-4">
              <div className="flex items-start gap-2.5">
                <TypeTile type={r.type} size="sm" />
                <span className="flex min-w-0 flex-col">
                  <h2 className="m-0 font-[family-name:var(--font-inter)]! text-[14.5px] font-semibold! leading-snug tracking-normal! text-hmm-ink">
                    <Link href={href} className={`rounded hover:underline ${RING}`}>{r.title}</Link>
                  </h2>
                  <small className="text-[12.5px] text-hmm-muted">{[typeLabel(r.type), r.category?.trim()].filter(Boolean).join(' · ')}</small>
                </span>
              </div>
              {r.description && <p className="m-0 line-clamp-3 text-[13px] leading-normal text-hmm-ink-2">{r.description}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hmm-line px-4 py-3">
              <span className="text-[12.5px] tabular-nums text-hmm-muted">{formatDate(r.publication_date)}</span>
              <span className="inline-flex flex-wrap gap-1.5">
                <OpenLink r={r} />
                <Link href={href} aria-label={`View: ${r.title}`} className={SMALL_BTN}>View<Svg className="h-3.5 w-3.5">{RI.eye}</Svg></Link>
              </span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
