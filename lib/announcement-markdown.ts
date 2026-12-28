// HMM-562: the announcement editor's buttons add Markdown marks (bold **x**,
// italic _x_, "- " and "1. " lists, links [text](url)). The portals printed
// them as typed. This turns a message into simple blocks and inline pieces
// that a component renders as React elements, never as HTML, so a message
// can't inject markup. Only http(s) and mailto links become links.

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; children: Inline[] }
  | { kind: 'italic'; children: Inline[] }
  | { kind: 'link'; href: string; children: Inline[] }

export type Block =
  | { kind: 'paragraph'; lines: Inline[][] }
  | { kind: 'bullets'; items: Inline[][] }
  | { kind: 'numbers'; items: Inline[][] }

const SAFE_HREF = /^(https?:\/\/|mailto:)/i
const TOKEN = /\*\*(.+?)\*\*|(?<![\p{L}\p{N}_])_(.+?)_(?![\p{L}\p{N}_])|\[([^\]\n]+)\]\(([^)\s]+)\)/gu

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0
    if (at > last) out.push({ kind: 'text', text: text.slice(last, at) })
    if (m[1] !== undefined) out.push({ kind: 'bold', children: parseInline(m[1]) })
    else if (m[2] !== undefined) out.push({ kind: 'italic', children: parseInline(m[2]) })
    else if (SAFE_HREF.test(m[4])) out.push({ kind: 'link', href: m[4], children: parseInline(m[3]) })
    else out.push({ kind: 'text', text: m[0] })
    last = at + m[0].length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}

const BULLET = /^\s*[-*]\s+(.*)$/
const NUMBER = /^\s*\d+[.)]\s+(.*)$/

export function parseAnnouncement(body: string): Block[] {
  const blocks: Block[] = []
  for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
    const prev = blocks[blocks.length - 1]
    const b = BULLET.exec(raw)
    const n = b ? null : NUMBER.exec(raw)
    if (b) {
      if (prev?.kind === 'bullets') prev.items.push(parseInline(b[1]))
      else blocks.push({ kind: 'bullets', items: [parseInline(b[1])] })
    } else if (n) {
      if (prev?.kind === 'numbers') prev.items.push(parseInline(n[1]))
      else blocks.push({ kind: 'numbers', items: [parseInline(n[1])] })
    } else if (raw.trim() === '') {
      if (prev && !(prev.kind === 'paragraph' && prev.lines.length === 0)) blocks.push({ kind: 'paragraph', lines: [] })
    } else if (prev?.kind === 'paragraph') {
      prev.lines.push(parseInline(raw))
    } else {
      blocks.push({ kind: 'paragraph', lines: [parseInline(raw)] })
    }
  }
  return blocks.filter(bl => bl.kind !== 'paragraph' || bl.lines.length > 0)
}

/** The message with its marks removed, on one line: for list previews. */
export function announcementPlainText(body: string): string {
  const flat = (xs: Inline[]): string => xs.map(x => (x.kind === 'text' ? x.text : flat(x.children))).join('')
  return parseAnnouncement(body)
    .flatMap(b => (b.kind === 'paragraph' ? b.lines : b.items).map(flat))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}
