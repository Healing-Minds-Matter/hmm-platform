import Link from 'next/link'
import type { ReactNode } from 'react'
import { createClient } from '@/lib/supabase/server'
import { todayDateString } from '@/lib/org-date'
import { formatPublicationDate } from './publication-message'
import {
  BASE, TYPE_PLURAL, clock, fileExt, isExternalUrl, publicationNote, resourceStatus, typeLabel, type TypeFilter,
} from './resource-list'
import { previewKind, resourceLink, type ResourceLink } from './resource-link'
import { PrivateStorageNote, RI, RING, SECONDARY, StatusPill, Svg, TypeTile, PRIMARY } from './resource-parts'
import { DeleteResourceButton } from './delete-resource-button'

// The redesigned resource detail page for Super Admins (portal redesign, Dec
// 2026, HMM-340; design: the prototype's resource detail). Super-Admin-only:
// the Champion portal keeps using resource-view.tsx, unchanged.
//
// Everything shown comes from the resource's own row. The in-page preview
// (Story 4.1 AC3) uses only the 1-hour signed link from resource-link.ts: an
// uploaded MP4 plays in a <video>, an uploaded PDF shows in an <iframe>.
// External links are never embedded; they open in a new tab.

const CARD = 'rounded-[18px] border border-hmm-line bg-hmm-surface'
const EYEBROW = 'm-0 mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-hmm-muted'

type Related = { id: string; title: string; type: string; status: string; publication_date: string }

export async function ResourceDetail({ id }: { id: string }) {
  const supabase = await createClient()
  const { data: r } = await supabase
    .from('resources')
    .select('id, title, description, type, category, category_id, status, publication_date, content_url, content_text, duration_seconds, estimated_completion, visible_to_champions, visible_to_gatekeepers')
    .eq('id', id)
    .maybeSingle()
  if (!r) return null

  const today = todayDateString()
  const status = resourceStatus(r, today)
  const link = await resourceLink(supabase, r.content_url)
  const preview = previewKind(r.type, link, r.content_url)
  const ext = fileExt(r.content_url)

  // "More in <category>": up to 3 other real resources with the same category.
  let related: Related[] = []
  if (r.category_id || r.category) {
    let q = supabase.from('resources').select('id, title, type, status, publication_date').neq('id', r.id)
    q = r.category_id ? q.eq('category_id', r.category_id) : q.eq('category', r.category!)
    const { data } = await q.order('publication_date', { ascending: false }).order('id').limit(3)
    related = data ?? []
  }

  const seg: TypeFilter | null = r.type === 'video' || r.type === 'document' || r.type === 'article' ? r.type : null
  const length = r.type === 'video' && r.duration_seconds ? clock(r.duration_seconds) : null
  const source = isExternalUrl(r.content_url)
    ? 'External link'
    : r.content_url
      ? `Uploaded ${ext ?? ''} file`.replace('  ', ' ')
      : r.content_text?.trim() ? 'Written in HMM' : 'No content yet'
  const pubLine = status === 'draft' ? 'Draft · not visible yet' : `${status === 'scheduled' ? 'Goes live' : 'Published'} ${formatPublicationDate(r.publication_date)}`
  const audience = [r.visible_to_champions && 'Champions (web portal)', r.visible_to_gatekeepers && 'Gatekeepers (mobile app)'].filter(Boolean) as string[]

  const facts: [string, ReactNode][] = [['Type', typeLabel(r.type)]]
  if (length) facts.push(['Length', length])
  if (r.estimated_completion?.trim()) facts.push(['Estimated completion', r.estimated_completion])
  facts.push(
    ['Category', r.category?.trim() || 'No category'],
    ['Source', source],
    ['Publication date', status === 'draft' ? 'Set when published' : formatPublicationDate(r.publication_date)],
    ['Visible to', audience.length ? audience.map(a => <span key={a} className="block">{a}</span>) : 'No one'],
  )

  return (
    <div data-hmm-page className={`flex min-w-0 flex-col gap-5 p-6 max-sm:p-4 [&_a:focus-visible]:outline-solid [&_button:focus-visible]:outline-solid`}>
      <section className="hmm-rise flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-hmm-ink-2">
            <Link href={BASE} className={`inline-flex items-center gap-1 rounded font-semibold text-hmm-link hover:underline ${RING}`}>
              <Svg className="h-3.5 w-3.5">{RI.back}</Svg>Resources
            </Link>
            {seg && <>
              <span aria-hidden="true">/</span>
              <Link href={`${BASE}?type=${seg}`} className={`rounded font-semibold text-hmm-link hover:underline ${RING}`}>{TYPE_PLURAL[seg]}</Link>
            </>}
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="max-w-[40ch] truncate">{r.title}</span>
          </nav>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="m-0 break-words font-[family-name:var(--font-inter)]! text-[26px] font-bold! leading-[1.15] tracking-[-0.025em]! text-hmm-ink sm:text-[30px]">{r.title}</h1>
            <StatusPill status={status} />
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-hmm-ink-2">
            <span className="rounded-full border border-hmm-line px-2.5 py-0.5 font-semibold">{typeLabel(r.type)}</span>
            <span className="rounded-full border border-hmm-line px-2.5 py-0.5 font-semibold">{r.category?.trim() || 'No category'}</span>
            <span>{[pubLine, length, ext].filter(Boolean).join(' · ')}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 max-sm:w-full max-sm:[&>*]:flex-1">
          <Link href={`${BASE}/${r.id}/edit`} className={SECONDARY}><Svg>{RI.edit}</Svg>Edit</Link>
          <DeleteResourceButton resource={{ id: r.id, title: r.title }} />
        </div>
      </section>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Viewer title={r.title} type={r.type} preview={preview} link={link} ext={ext} text={r.content_text} />
          {r.description?.trim() && (
            <section aria-labelledby="about" className={`${CARD} p-5`}>
              <h2 id="about" className={EYEBROW}>Description</h2>
              <p className="m-0 whitespace-pre-line break-words text-[14px] leading-[1.6] text-hmm-ink-2">{r.description}</p>
            </section>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-5" aria-label="About this resource">
          <div className={`${CARD} flex flex-col gap-4 p-5`}>
            {link && (
              <a href={link.href} target="_blank" rel="noopener noreferrer" className={`${PRIMARY} w-full`}>
                <Svg>{link.kind === 'external' ? RI.ext : RI.download}</Svg>
                {link.kind === 'external' ? (r.type === 'article' ? 'Open the article link' : 'Open the link') : r.type === 'video' ? 'Open the video' : ext === 'PDF' ? 'Download PDF' : 'Download file'}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
            <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[13px]">
              {facts.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-hmm-muted">{k}</dt>
                  <dd className="m-0 break-words text-right font-medium text-hmm-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="rounded-xl border border-hmm-line bg-hmm-inset p-3.5">
              <div className="flex items-center justify-between gap-2"><b className="text-[13px] text-hmm-ink">Publication</b><StatusPill status={status} /></div>
              <p className="m-0 mt-1.5 text-[12.5px] text-hmm-ink-2">{publicationNote(status, r.publication_date)}</p>
            </div>
          </div>

          {related.length > 0 && (
            <section aria-labelledby="more-in" className={`${CARD} p-5`}>
              <h2 id="more-in" className={EYEBROW}>More in {r.category?.trim() || 'this category'}</h2>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {related.map(x => {
                  const st = resourceStatus(x, today)
                  return (
                    <li key={x.id}>
                      <Link href={`${BASE}/${x.id}`} className={`-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-hmm-subtle ${RING}`}>
                        <TypeTile type={x.type} />
                        <span className="flex min-w-0 flex-col">
                          <b className="truncate text-[13px] text-hmm-ink">{x.title}</b>
                          <small className="text-[12px] text-hmm-muted">{typeLabel(x.type)} · {st === 'scheduled' ? `Scheduled ${formatPublicationDate(x.publication_date)}` : st === 'draft' ? 'Draft' : 'Live'}</small>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <PrivateStorageNote />
    </div>
  )
}

function Viewer({ title, type, preview, link, ext, text }: {
  title: string
  type: string
  preview: 'video' | 'pdf' | null
  link: ResourceLink | null
  ext: string | null
  text: string | null
}) {
  if (preview === 'video' && link) {
    return (
      <section aria-label="Video" className={`${CARD} overflow-hidden`}>
        {/* The signed link lasts 1 hour (resource-link.ts); nothing loads until Play. */}
        <video controls preload="none" src={link.href} className="block aspect-video w-full bg-black" aria-label={`Video: ${title}`}>
          <a href={link.href}>Open the video</a>
        </video>
        <p className="m-0 flex items-center gap-2 border-t border-hmm-line px-4 py-2.5 text-[12px] text-hmm-muted">
          <Svg className="h-3.5 w-3.5 flex-none">{RI.lock}</Svg>Plays from private storage. If it stops loading after an hour, reload the page.
        </p>
      </section>
    )
  }
  if (preview === 'pdf' && link) {
    return (
      <section aria-label="PDF preview" className={`${CARD} overflow-hidden`}>
        <iframe src={link.href} title={`PDF preview: ${title}`} className="block h-[70vh] min-h-[420px] w-full border-0 bg-hmm-inset" />
        <p className="m-0 flex items-center gap-2 border-t border-hmm-line px-4 py-2.5 text-[12px] text-hmm-muted">
          <Svg className="h-3.5 w-3.5 flex-none">{RI.lock}</Svg>Shown from private storage. If it stops loading after an hour, reload the page.
        </p>
      </section>
    )
  }
  if (type === 'article' && text?.trim()) {
    return (
      <article aria-label="Article" className={`${CARD} p-7 max-sm:p-5`}>
        <div className="whitespace-pre-wrap break-words text-[15px] leading-7 text-hmm-ink">{text}</div>
      </article>
    )
  }

  // No in-page preview: say why, and point to the button that opens it.
  const message = !link
    ? (type === 'article' ? 'This article has no text or link yet.' : 'This resource has no file or link yet.')
    : link.kind === 'external'
      ? 'This resource is an external link. It opens in a new tab.'
      : `There is no in-page preview for ${ext ? `${ext} files` : 'this file'}. Download it to open it.`
  return (
    <section aria-label="Content" className={`${CARD} flex items-center gap-4 p-6`}>
      <TypeTile type={type} size="lg" />
      <div className="min-w-0">
        <p className="m-0 text-[14px] text-hmm-ink">{message}</p>
        {link?.kind === 'external' && <p className="m-0 mt-1 break-all text-[12.5px] text-hmm-muted">{link.href}</p>}
      </div>
    </section>
  )
}
