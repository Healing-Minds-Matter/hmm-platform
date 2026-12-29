import { Fragment, type ReactNode } from 'react'
import { parseAnnouncement, type Inline } from '@/lib/announcement-markdown'

// HMM-562: an announcement's message with its formatting (bold, italic,
// lists, links) shown as formatting. Built from React elements only.
function inline(xs: Inline[]): ReactNode {
  return xs.map((x, i) => {
    if (x.kind === 'text') return <Fragment key={i}>{x.text}</Fragment>
    if (x.kind === 'bold') return <strong key={i} className="font-semibold">{inline(x.children)}</strong>
    if (x.kind === 'italic') return <em key={i}>{inline(x.children)}</em>
    return (
      <a key={i} href={x.href} target="_blank" rel="noopener noreferrer"
        className="font-medium text-hmm-amber-ink underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus">
        {inline(x.children)}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    )
  })
}

export function AnnouncementBody({ body, className = '' }: { body: string; className?: string }) {
  return (
    <div className={`flex flex-col gap-2.5 break-words ${className}`}>
      {parseAnnouncement(body).map((b, i) => {
        if (b.kind === 'paragraph') {
          return <p key={i} className="m-0">{b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>
        }
        const items = b.items.map((it, j) => <li key={j}>{inline(it)}</li>)
        return b.kind === 'bullets'
          ? <ul key={i} className="m-0 list-disc pl-5">{items}</ul>
          : <ol key={i} className="m-0 list-decimal pl-5">{items}</ol>
      })}
    </div>
  )
}
