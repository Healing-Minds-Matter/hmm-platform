'use client'

// The in-portal user manual (sheet row 55): a searchable guide for the
// signed-in user's own role, opened at the section for the page they came from
// (the header's ? icon links to #<section>), with a support contact.
//
// Champion redesign 2 (design: Design/champion-portal-v2/pages/help.html;
// pattern: the Super Admin Help page). The same manual, search and #links as
// before. Answers open and close (buttons with aria-expanded); a search opens
// every match and marks the searched words.
import Link from 'next/link'
import { flushSync } from 'react-dom'
import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { EmptyState } from '@/components/hmm/list-states'
import { HmmPage, PageHeader } from '@/components/hmm/page-header'
import { EYEBROW, HI, Icon } from '@/components/hmm/ui'
import { searchManual } from '@/lib/help/topics'
import type { HelpArticle, HelpManual } from '@/lib/help/types'
import { answerAnchor, hashTarget, highlightParts, sectionPage } from './help-view'

const RING = 'focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'
const CARD = 'hmm-card min-w-0 hover:transform-none!'
const HEADING = 'm-0 font-[family-name:var(--font-inter)]! font-bold! tracking-normal! text-hmm-ink'

// Each section's icon: the sidebar's icon for its page, a person for signing in.
const SECTION_ICON: Record<string, ReactNode> = {
  'getting-started': <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  gatekeepers: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 20a6.5 6.5 0 0 0-3-5.5" /></>,
  certifications: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  events: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  announcements: <><path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z" /><path d="M16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14" /></>,
  resources: <path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2h13" />,
}
const sectionIcon = (id: string) => SECTION_ICON[id] ?? HI.info
const titleId = (sectionId: string) => `${sectionId}-title`

export function HelpCentre({ manual, supportEmail }: { manual: HelpManual; supportEmail: string | null }) {
  const [query, setQuery] = useState('')
  // What the URL's #link points at: a section, and maybe one answer in it.
  const [target, setTarget] = useState<{ section: string; answer: string | null } | null>(null)
  // Answers the user opened or closed, by "section/answer". The rest follow the default.
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const layoutRef = useRef<HTMLDivElement>(null)
  const searchId = useId()

  const searching = query.trim() !== ''
  const sections = searchManual(manual, query)
  const current = target?.section ?? null

  // Highlight the section the ? icon pointed at (and keep it in step with later jumps).
  useEffect(() => {
    const read = () => setTarget(hashTarget(manual.sections, window.location.hash))
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [manual])

  // A search from further down the page starts at the first match (70: under the top bar).
  useEffect(() => {
    const layout = layoutRef.current
    if (query && layout && layout.getBoundingClientRect().top < 70) layout.scrollIntoView({ block: 'start' })
  }, [query])

  function search(value: string) {
    setQuery(value)
    setToggled({})
  }

  // Picking a topic while searching clears the search first (flushSync), so the
  // section is on the page for the browser to jump to; then its heading gets focus.
  function goTo(e: MouseEvent<HTMLAnchorElement>, sectionId: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return // opens in a new tab, as usual
    flushSync(() => search(''))
    requestAnimationFrame(() => document.getElementById(titleId(sectionId))?.focus({ preventScroll: true }))
  }

  return (
    <HmmPage>
      <PageHeader
        section={manual.title}
        title="Help"
        intro={`${manual.title}: how to do the main tasks in the portal. Search, or pick a topic.`}
      />

      <div ref={layoutRef} className="grid scroll-mt-3 grid-cols-1 items-start gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-3 lg:max-h-[calc(100dvh-96px)] lg:overflow-y-auto lg:overscroll-contain">
          <div className={`${CARD} p-[18px] max-sm:p-4`}>
            <label htmlFor={searchId} className="mb-2 block text-[13px] font-semibold text-hmm-ink">Search help</label>
            <div className="flex h-10 items-center gap-2 rounded-[10px] border border-hmm-line-strong bg-hmm-glass-strong px-3 text-hmm-ink-2 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-hmm-focus">
              <Icon className="h-4 w-4 flex-none">{HI.search}</Icon>
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={e => search(e.target.value)}
                placeholder="e.g. reset password"
                className="min-w-0 flex-1 bg-transparent text-[13.5px] text-hmm-ink placeholder:text-hmm-placeholder focus:outline-none"
              />
            </div>
            <p role="status" className="mt-1.5 min-h-[18px] text-[12px] text-hmm-ink-2">
              {searching && (sections.length
                ? `Showing results for “${query}”.`
                : <span className="sr-only">{`No help topics match “${query}”. Try other words, or contact support.`}</span>)}
            </p>

            <h2 id="help-topics" className={`${EYEBROW} mb-1.5 mt-3 text-hmm-ink-2!`}>Sections</h2>
            <nav aria-label="Help topics">
              <ul className="m-0 grid list-none gap-0.5 p-0 max-lg:grid-cols-2 max-sm:grid-cols-1">
                {manual.sections.map(s => {
                  const on = current === s.id
                  return (
                    <li key={s.id} className="min-w-0">
                      <a
                        href={`#${s.id}`}
                        onClick={e => goTo(e, s.id)}
                        aria-current={on ? 'location' : undefined}
                        className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13.5px] transition-colors ${RING} ${
                          on ? 'bg-hmm-amber-tint font-semibold text-hmm-ink' : 'text-hmm-ink-2 hover:bg-hmm-subtle hover:text-hmm-ink'
                        }`}
                      >
                        <Icon className={`h-4 w-4 flex-none ${on ? 'text-hmm-amber-ink' : ''}`}>{sectionIcon(s.id)}</Icon>
                        <span className="min-w-0">{s.title}</span>
                      </a>
                    </li>
                  )
                })}
              </ul>
            </nav>
          </div>

          <section aria-labelledby="help-contact" className={`${CARD} p-[18px] max-sm:p-4`}>
            <h2 id="help-contact" className={`${HEADING} text-[14px]`}>Still need help?</h2>
            {supportEmail ? (
              <>
                <p className="mt-1 text-[12.5px] leading-normal text-hmm-ink-2">Email the HMM support team:</p>
                <CopyableEmail email={supportEmail} />
              </>
            ) : (
              <p className="mt-1 text-[12.5px] leading-normal text-hmm-ink-2">Contact your HMM administrator. (A support email hasn’t been set up yet.)</p>
            )}
          </section>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {sections.length === 0 && (
            <div className={CARD}>
              <EmptyState icon={HI.search} title={`No help topics match “${query}”.`} text="Try other words, or contact support." />
            </div>
          )}
          {sections.map(section => {
            const here = current === section.id && !searching
            const page = sectionPage(section)
            return (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={titleId(section.id)}
                className={`${CARD} scroll-mt-3 p-5 max-sm:p-4 ${here ? 'border-hmm-amber! shadow-[0_0_0_3px_var(--hmm-amber-tint)]!' : ''}`}
              >
                <div className="mb-2 flex flex-wrap items-start gap-3">
                  <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-hmm-navy-soft text-hmm-navy">
                    <Icon className="h-[18px] w-[18px]">{sectionIcon(section.id)}</Icon>
                  </span>
                  <div className="min-w-[180px] flex-1">
                    <h2 id={titleId(section.id)} tabIndex={-1} className={`${HEADING} rounded text-[16px] ${RING}`}>{section.title}</h2>
                    <p className="mt-0.5 text-[12.5px] text-hmm-ink-2">{section.summary}</p>
                  </div>
                  {page && (
                    <Link href={page.href} className={`self-center rounded text-[12.5px] font-semibold text-hmm-link hover:underline ${RING}`}>
                      Open {page.name} <span aria-hidden="true">→</span>
                    </Link>
                  )}
                </div>
                {section.articles.map((a, i) => {
                  const key = `${section.id}/${a.id}`
                  // Opened by default: every match of a search; otherwise the answer the
                  // #link names, or the first answer of the section the ? icon opened.
                  const linked = here && (target?.answer ? target.answer === a.id : i === 0)
                  const open = toggled[key] ?? (searching || linked)
                  return (
                    <Answer
                      key={a.id}
                      anchor={answerAnchor(section.id, a.id)}
                      article={a}
                      query={query}
                      open={open}
                      onToggle={() => setToggled(t => ({ ...t, [key]: !open }))}
                    />
                  )
                })}
              </section>
            )
          })}
        </div>
      </div>
    </HmmPage>
  )
}

/** One question: a button that opens and closes its answer. */
function Answer({ anchor, article: a, query, open, onToggle }: {
  anchor: string
  article: HelpArticle
  query: string
  open: boolean
  onToggle: () => void
}) {
  const panelId = `${anchor}-answer`
  const list = 'm-0 flex flex-col gap-1.5 pl-5'
  return (
    <div id={anchor} className="scroll-mt-3 border-t border-hmm-line">
      <h3 className="m-0 font-[family-name:var(--font-inter)]! text-[14px] font-semibold! tracking-normal! text-hmm-ink">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className={`flex w-full items-center justify-between gap-3 rounded-md px-0.5 py-[13px] text-left text-[14px] font-semibold text-hmm-ink ${RING}`}
        >
          <span className="min-w-0"><Marked text={a.title} query={query} /></span>
          <Icon className={`h-4 w-4 flex-none text-hmm-ink-2 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></Icon>
        </button>
      </h3>
      <div id={panelId} hidden={!open} className="max-w-[72ch] px-0.5 pb-4 text-[13.5px] leading-relaxed text-hmm-ink-2">
        <div className="flex flex-col gap-2.5">
          {a.intro && <p className="m-0"><Marked text={a.intro} query={query} /></p>}
          {a.steps && <ol className={`${list} list-decimal`}>{a.steps.map(s => <li key={s}><Marked text={s} query={query} /></li>)}</ol>}
          {a.notes && <ul className={`${list} list-disc`}>{a.notes.map(n => <li key={n}><Marked text={n} query={query} /></li>)}</ul>}
        </div>
      </div>
    </div>
  )
}

/** Text with the searched words marked. */
function Marked({ text, query }: { text: string; query: string }) {
  return highlightParts(text, query).map((p, i) => p.hit
    ? <mark key={i} className="rounded-[3px] bg-hmm-amber-tint px-0.5 font-semibold text-hmm-ink">{p.text}</mark>
    : p.text)
}

// The address as selectable text, with a copy button (mail links don't work
// for everyone, so the text itself is what matters).
function CopyableEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email)
      setCopied('done')
    } catch {
      setCopied('failed')
    }
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span className="select-all break-all text-[12.5px] font-semibold text-hmm-link">{email}</span>
      <button type="button" onClick={copy} className={`rounded-lg border border-hmm-line-strong bg-hmm-glass-strong px-2.5 py-1 text-[12px] font-semibold text-hmm-ink hover:bg-hmm-subtle ${RING}`}>
        Copy
      </button>
      <span role="status" className="text-[12px] text-hmm-ink-2">
        {copied === 'done' ? 'Copied.' : copied === 'failed' ? 'Couldn’t copy. Select the address instead.' : ''}
      </span>
    </div>
  )
}
