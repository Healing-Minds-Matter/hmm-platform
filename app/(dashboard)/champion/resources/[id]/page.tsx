import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { CSSProperties, ReactNode } from 'react'
import { createClient } from '@/lib/supabase/server'
import { HmmPage } from '@/components/hmm/page-header'
import { BTN_PRIMARY } from '@/components/hmm/ui'
import { loadChampionResource, loadChampionResources } from '../resource-data'
import { BASE, formatDate, formatLabel, isExternalUrl, moreResources, typeLabel } from '../resource-list'
import { RI, RING, ResourcePicture, Svg, TypeTile } from '../resource-parts'

export const metadata = { title: 'Resource — HMM Champion' }

// One resource, read only (Champion redesign 14; design: the prototype's
// resource page). What a Champion may open is decided by the database
// (published, visible to Champions, go-live date reached, not deleted), and
// this page asks for published ones only, as before. The content opens exactly
// as before: the same link, in a new tab (no player or preview in the page).

const CARD = 'hmm-card hmm-rise min-w-0 hover:transform-none!'
const LABEL = 'm-0 font-[family-name:var(--font-inter)]! text-[11px] font-semibold! uppercase tracking-[0.08em]! text-hmm-muted'

export default async function ChampionViewResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const r = await loadChampionResource(supabase, id)
  if (!r) notFound()
  const { rows: all } = await loadChampionResources(supabase, { withLinks: false })
  const more = moreResources(r, all)
  const format = formatLabel(r)
  const category = r.category?.trim() || null
  const external = isExternalUrl(r.content_url)
  const openText = r.type === 'article' ? 'Open the article link' : 'Open the file'

  return (
    <HmmPage>
      <section className="hmm-rise flex min-w-0 flex-col gap-2">
        <nav aria-label="Breadcrumb" className="text-[13px] text-hmm-ink-2">
          <ol className="m-0 flex min-w-0 list-none flex-wrap items-center gap-1.5 p-0">
            <li><Link href={BASE} className={`rounded font-semibold text-hmm-link hover:underline ${RING}`}>Learning Resources</Link></li>
            <li aria-hidden="true">›</li>
            <li aria-current="page" className="min-w-0 truncate">{r.title}</li>
          </ol>
        </nav>
        <h1 className="m-0 font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink sm:text-[30px]">{r.title}</h1>
        <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-hmm-ink-2">
          <Chip>{typeLabel(r.type)}</Chip>
          {category && <Chip>{category}</Chip>}
          <span>Published {formatDate(r.publication_date)}{format !== '—' && <> · {format}</>}</span>
        </p>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className={`${CARD} overflow-hidden`} style={{ '--d': '60ms' } as CSSProperties} aria-label={r.title}>
          <ResourcePicture r={r} className={r.type === 'article' ? 'h-[140px]' : 'h-[220px] max-sm:h-[170px]'} />
          <div className="flex max-w-[72ch] flex-col gap-3 p-6 text-[14px] leading-relaxed text-hmm-ink-2 max-sm:p-4">
            {r.type !== 'article' && r.link && (
              <p className="m-0 inline-flex items-center gap-1.5 text-[12.5px] text-hmm-muted"><Svg className="h-3.5 w-3.5">{RI.ext}</Svg>Opens in a new tab</p>
            )}
            {r.description && <p className="m-0">{r.description}</p>}
            {r.content_text && <div className="whitespace-pre-wrap border-t border-hmm-line pt-4 text-[15px] leading-7 text-hmm-ink">{r.content_text}</div>}
            {!r.content_text && !r.link && <p className="m-0 text-[13px] text-hmm-muted">This resource has no content yet.</p>}
          </div>
        </article>

        <aside className="flex min-w-0 flex-col gap-4">
          <section className={`${CARD} flex flex-col gap-4 p-5`} style={{ '--d': '120ms' } as CSSProperties} aria-label="About this resource">
            {r.link && (
              <div className="flex flex-col gap-2">
                <a href={r.link} target="_blank" rel="noopener noreferrer" className={`${BTN_PRIMARY} w-full justify-center focus-visible:outline-solid`}>
                  <Svg className="h-4 w-4">{r.type === 'document' || r.type === 'other' ? RI.download : RI.ext}</Svg>
                  {openText}<span className="sr-only"> (opens in a new tab)</span>
                </a>
                {external && <span className="break-all text-[12px] text-hmm-muted">{r.content_url}</span>}
              </div>
            )}
            <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
              {([['Type', typeLabel(r.type)], ['Category', category ?? '—'], ['Format', format], ['Published', formatDate(r.publication_date)]] as const).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-hmm-muted">{k}</dt>
                  <dd className="m-0 min-w-0 text-right font-medium text-hmm-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          {more.length > 0 && (
            <section className={`${CARD} p-5`} style={{ '--d': '180ms' } as CSSProperties} aria-labelledby="more-resources">
              <h2 id="more-resources" className={`${LABEL} mb-2`}>More resources</h2>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {more.map(x => (
                  <li key={x.id}>
                    <Link href={`${BASE}/${x.id}`} className={`flex items-center gap-2.5 rounded-[10px] p-2 transition-colors hover:bg-hmm-subtle ${RING}`}>
                      <TypeTile type={x.type} size="sm" />
                      <span className="flex min-w-0 flex-col">
                        <b className="truncate text-[13px] font-semibold text-hmm-ink">{x.title}</b>
                        <small className="truncate text-[12px] text-hmm-muted">{[typeLabel(x.type), x.category?.trim()].filter(Boolean).join(' · ')}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </HmmPage>
  )
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-hmm-line bg-hmm-glass-strong px-2.5 py-0.5 text-[12px] font-semibold text-hmm-ink-2">{children}</span>
}
