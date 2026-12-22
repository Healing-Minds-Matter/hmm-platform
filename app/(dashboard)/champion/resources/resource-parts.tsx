import type { ReactNode } from 'react'
import { BTN_ICON } from '@/components/hmm/ui'
import { fileExt, openLabel, typeLabel, type ChampionResource } from './resource-list'

// Small pieces of the Champion Learning Resources pages (Champion redesign 14):
// icons, type tiles, the decorative card pictures and the open link. Champion
// copies of the Super Admin page's parts (super-admin/resources/resource-parts.tsx).
// Work in server and client components.

// Tailwind 4: focus:outline-none sets the outline style to none, so a
// focus-visible ring also needs outline-solid or it is never drawn.
export const RING = 'focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'
export const ICON_BTN = `${BTN_ICON} focus-visible:outline-solid`
/** The shared toolbar and dropdown buttons don't add outline-solid; this adds it from the page. */
export const RING_FIX = '[&_button:focus-visible]:outline-solid [&_a:focus-visible]:outline-solid'
/** A small text button (card view's View / Preview / Read / Download). */
export const SMALL_BTN = `inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-hmm-line-strong bg-hmm-glass-strong px-2.5 text-[12.5px] font-semibold text-hmm-ink transition-colors hover:bg-hmm-subtle ${RING}`

export const Svg = ({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>{children}</svg>
)

export const RI = {
  book: <path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2h13" />,
  video: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></>,
  doc: <><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5M8 13h8M8 17h5" /></>,
  article: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h5" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  ext: <path d="M14 4h6v6M10 14 20 4M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  tag: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
  sort: <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  cards: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  play: <path d="m8 5.5 11 6.5-11 6.5z" fill="currentColor" />,
}

const TYPE_ICON: Record<string, ReactNode> = { video: RI.video, document: RI.doc, article: RI.article, other: RI.doc }
// Icon tile tints per type; light text colours are 4.5:1+ on their tint, dark mode uses the theme ink.
const TYPE_TONE: Record<string, string> = {
  video: 'bg-hmm-navy-soft text-hmm-navy',
  document: 'bg-hmm-amber-tint text-hmm-amber-ink',
  article: 'bg-hmm-teal-soft text-[#0B6B60] [.hmm-dark_&]:text-hmm-teal',
  other: 'bg-hmm-subtle text-hmm-ink-2',
}

export const typeIcon = (type: string): ReactNode => TYPE_ICON[type] ?? RI.doc

/** The list's icon for a resource type: a plain outlined circle, as in the prototype (the marker in the Type column has the colour). */
export function TypeRing({ type }: { type: string }) {
  return (
    <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-full border border-hmm-line-strong text-hmm-ink-2">
      <Svg className="h-[15px] w-[15px]">{type === 'video' ? <path d="m8 5.5 11 6.5-11 6.5z" /> : typeIcon(type)}</Svg>
    </span>
  )
}

/** The rounded icon tile for a resource type. */
export function TypeTile({ type, size = 'md' }: { type: string; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-12 w-12 rounded-[13px]' : size === 'sm' ? 'h-8 w-8 rounded-[9px]' : 'h-9 w-9 rounded-[10px]'
  return (
    <span aria-hidden="true" className={`grid flex-none place-items-center ${box} ${TYPE_TONE[type] ?? TYPE_TONE.other}`}>
      <Svg className={size === 'lg' ? 'h-[22px] w-[22px]' : 'h-[17px] w-[17px]'}>{typeIcon(type)}</Svg>
    </span>
  )
}

// Video is the prototype's blue: the theme's navy turns light grey in dark mode.
const DOT: Record<string, string> = { video: 'bg-[#2A6FDB]', document: 'bg-hmm-amber', article: 'bg-hmm-teal', other: 'bg-hmm-muted' }

/** "■ Video" for the Type column. */
export function TypeDot({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-hmm-ink-2">
      <i aria-hidden="true" className={`h-2 w-2 flex-none rounded-[2px] ${DOT[type] ?? DOT.other}`} />{typeLabel(type)}
    </span>
  )
}

// The design's card pictures: one gradient per category (the same category always
// gets the same one). Decorative only; any text on them sits on a dark chip.
const GRADIENTS = [
  ['#0F8F7E', '#2A6FDB', '#9BB86A'], ['#2347B8', '#5C8FE0', '#B8A06A'], ['#8A3B5C', '#D9708F', '#E9B07A'],
  ['#5B3FA0', '#9C7FE0', '#E2B26A'], ['#1B5FA8', '#3BC2C9', '#9FD5A6'], ['#45556F', '#8FA3C2', '#C9B27A'],
]
export function categoryGradient(category: string | null): string {
  const c = category?.trim() || '—'
  const [a, b, d] = GRADIENTS[[...c].reduce((n, ch) => n + ch.charCodeAt(0), 0) % GRADIENTS.length]
  return `radial-gradient(circle at 80% 20%, ${d}cc, transparent 55%), linear-gradient(135deg, ${a}, ${b})`
}
const CHIP = 'absolute rounded-md bg-[rgba(10,20,40,0.72)] px-2 py-0.5 text-[11px] font-semibold text-white'

/** The decorative picture at the top of a card, or the resource page's banner. */
export function ResourcePicture({ r, className = 'h-[132px]' }: { r: Pick<ChampionResource, 'type' | 'category' | 'content_url' | 'has_text'>; className?: string }) {
  const ext = fileExt(r.content_url)
  if (r.type === 'video') {
    return (
      <div aria-hidden="true" className={`relative grid place-items-center overflow-hidden bg-[linear-gradient(135deg,#0B1F3A,#1E4BB8)] ${className}`}>
        <span className={`${CHIP} left-3 top-3 inline-flex items-center gap-1`}><Svg className="h-3 w-3">{RI.play}</Svg>Video</span>
        <span className="grid h-12 w-12 place-items-center rounded-full bg-white/90 text-[#0B1F3A] shadow-lg"><Svg className="ml-0.5 h-5 w-5">{RI.play}</Svg></span>
      </div>
    )
  }
  if (r.type === 'document' || r.type === 'other') {
    return (
      <div aria-hidden="true" className={`relative grid place-items-center overflow-hidden bg-hmm-navy-soft ${className}`}>
        <span className={`${CHIP} left-3 top-3`}>{ext ?? 'Link'}</span>
        <span className="flex h-[78%] w-[42%] max-w-[120px] flex-col gap-1.5 rounded-md bg-white p-3 shadow-md">
          {['w-3/4', 'w-full', 'w-full', 'w-5/6', 'w-2/3'].map((w, i) => <i key={i} className={`h-1.5 rounded-full bg-[#CBD5E1] ${w}`} />)}
        </span>
      </div>
    )
  }
  return (
    <div aria-hidden="true" className={`relative overflow-hidden ${className}`} style={{ background: categoryGradient(r.category) }}>
      <i className="absolute -bottom-8 -left-6 h-28 w-28 rounded-full bg-white/15" />
      <i className="absolute -right-4 -top-10 h-24 w-24 rounded-full bg-white/10" />
      {r.category?.trim() && <span className={`${CHIP} bottom-3 left-3 max-w-[70%] truncate`}>{r.category.trim()}</span>}
    </div>
  )
}

/**
 * The open action: the same link as before, in a new tab (Preview, Read or
 * Download). `icon` shows it as an icon button (list view).
 */
export function OpenLink({ r, icon = false }: { r: Pick<ChampionResource, 'type' | 'title' | 'link' | 'content_url'>; icon?: boolean }) {
  if (!r.link) return null
  const label = openLabel(r.type)
  const glyph = r.type === 'document' || r.type === 'other' ? RI.download : RI.ext
  return (
    <a
      href={r.link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label}: ${r.title} (opens in a new tab)`}
      title={icon ? label : undefined}
      className={icon ? `${ICON_BTN} h-8! w-8!` : SMALL_BTN}
    >
      {icon ? <Svg>{glyph}</Svg> : <>{label}<Svg className="h-3.5 w-3.5">{glyph}</Svg></>}
    </a>
  )
}
