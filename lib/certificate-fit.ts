// Text layout for certificate text boxes, shared by the PDF
// (lib/certificate-pdf.server.ts) and the designer preview
// (components/certifications/certificate-preview.tsx), so both break lines and
// size names the same way. Pure: the caller passes in how to measure text.
//
// A box that holds {full_name} is fitted (HMM-623): a long name shrinks to stay
// on the box's lines; below NAME_MIN_SCALE of the designed size it may take one
// more line, then shrinks further, so it never runs into the item below it.

import {
  LINE_HEIGHT, RULE_GAP, RULE_WIDTH, UPPER_TRACKING, fillPlaceholders, splitRuns,
  type Design, type PlaceholderValues, type Script, type TextItem,
} from '@/lib/certificate-design'

// Advance width of `text` at font size 1 in the box's font for that script, without letter spacing.
export type MeasureEm = (script: Script, text: string) => number

export type Piece = { script: Script; text: string; em: number }
export type Token = { space: boolean; pieces: Piece[]; em: number }

// Smallest size (share of the designed size) a name keeps before it may wrap.
export const NAME_MIN_SCALE = 0.6
// Two lines are tried down to this share of the designed size.
const LOWEST_SCALE = 0.1

// Letter spacing (em) is added after every character, as CSS letter-spacing does,
// so the gaps between words are the same in the PDF and the preview.
export function measureParagraphs(text: string, trackingEm: number, measure: MeasureEm): Token[][] {
  return text.split('\n').map(para =>
    para.split(/(\s+)/).filter(t => t.length).map(t => {
      const pieces = splitRuns(t).map(r => ({ script: r.script, text: r.text, em: measure(r.script, r.text) + trackingEm * r.text.length }))
      return { space: /^\s+$/.test(t), pieces, em: pieces.reduce((s, p) => s + p.em, 0) }
    }))
}

// Breaks at spaces only; a word wider than the box stays on its own line.
// Leading and trailing spaces of a line are dropped.
export function wrapParagraph(tokens: Token[], width: number, size: number): Piece[][] {
  const lines: Piece[][] = []
  let line: Token[] = []
  let lineEm = 0
  for (const t of tokens) {
    if (!t.space && line.length && (lineEm + t.em) * size > width + 0.01) {
      lines.push(trim(line))
      line = []
      lineEm = 0
    }
    if (t.space && !line.length) continue
    line.push(t)
    lineEm += t.em
  }
  lines.push(trim(line))
  return lines
}
function trim(line: Token[]): Piece[] {
  while (line.length && line[line.length - 1].space) line.pop()
  return line.flatMap(t => t.pieces)
}

export const wrapParagraphs = (paras: Token[][], width: number, size: number): Piece[][] =>
  paras.flatMap(p => wrapParagraph(p, width, size))

export const lineWidth = (line: Piece[], size: number) => line.reduce((s, p) => s + p.em, 0) * size

// Height of a box's text plus its line above or below, in points.
export function textBlockHeight(it: Pick<TextItem, 'line'>, lines: number, size: number, pageW: number): number {
  const rule = it.line === 'under' ? RULE_WIDTH.under : it.line === 'over' ? RULE_WIDTH.over : 0
  return lines * LINE_HEIGHT * size + (it.line === 'none' ? 0 : RULE_GAP * size + (rule / 100) * pageW)
}

// Points from the top of `it` to the top of the nearest item below it that
// shares some of its width (or to the bottom of the page).
export function spaceBelow(design: Pick<Design, 'items'>, it: TextItem, pageH: number): number {
  let next = 100
  for (const o of design.items) {
    if (o.id === it.id || o.y <= it.y) continue
    if (o.x < it.x + it.w && o.x + o.w > it.x) next = Math.min(next, o.y)
  }
  return ((next - it.y) / 100) * pageH
}

export type FitInput = {
  paras: Token[][]
  baseSize: number        // designed size, points
  width: number           // box width, points
  targetLines: number     // lines the box is designed for
  maxHeight: number       // points available for the text and its line
  blockHeight: (lines: number, size: number) => number
}

// Largest size that fits: the designed size if possible; else smaller on the
// same number of lines, down to NAME_MIN_SCALE; else one more line, shrinking
// as far as needed.
export function fitSize(o: FitInput): number {
  const fits = (size: number, maxLines: number) => {
    const lines = wrapParagraphs(o.paras, o.width, size)
    // A word wider than the box stays whole on its line, so widths are checked too.
    return lines.length <= maxLines && lines.every(l => lineWidth(l, size) <= o.width + 0.01)
      && o.blockHeight(lines.length, size) <= o.maxHeight + 0.01
  }
  // Largest size in [lo, hi] that fits, given it fits at lo (fit only gets easier as size drops).
  const search = (lo: number, hi: number, maxLines: number) => {
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2
      if (fits(mid, maxLines)) lo = mid
      else hi = mid
    }
    return Math.floor(lo * 100) / 100
  }
  const base = o.baseSize
  const min = base * NAME_MIN_SCALE
  const lowest = base * LOWEST_SCALE
  if (fits(base, o.targetLines)) return base
  if (fits(min, o.targetLines)) return search(min, base, o.targetLines)
  const more = o.targetLines + 1
  if (fits(min, more)) return min
  if (fits(lowest, more)) return search(lowest, min, more)
  // Absurdly long text: any number of lines, as long as it stays clear of the item below.
  if (fits(lowest / 10, Infinity)) return search(lowest / 10, lowest, Infinity)
  return lowest / 10
}

export type TextLayout = { size: number; lines: Piece[][]; fitted: boolean }

// Lays out one text box: its size in points and its lines.
export function layoutTextItem(
  it: TextItem, design: Pick<Design, 'items'>, values: PlaceholderValues, measure: MeasureEm, pageW: number, pageH: number,
): TextLayout {
  const baseSize = (it.size / 100) * pageW
  const width = (it.w / 100) * pageW
  const tracking = it.upper ? UPPER_TRACKING : 0
  const prepare = (t: string) => (it.upper ? t.toUpperCase() : t)
  const paras = measureParagraphs(prepare(fillPlaceholders(it.text, values)), tracking, measure)
  if (!it.text.includes('{full_name}')) return { size: baseSize, lines: wrapParagraphs(paras, width, baseSize), fitted: false }

  // The box is designed for as many lines as its text takes without the name.
  const rest = measureParagraphs(prepare(fillPlaceholders(it.text.replaceAll('{full_name}', ''), values)), tracking, measure)
  const targetLines = Math.max(1, wrapParagraphs(rest, width, baseSize).length)
  const blockHeight = (n: number, s: number) => textBlockHeight(it, n, s, pageW)
  const maxHeight = Math.max(spaceBelow(design, it, pageH), blockHeight(targetLines, baseSize))
  const size = fitSize({ paras, baseSize, width, targetLines, maxHeight, blockHeight })
  return { size, lines: wrapParagraphs(paras, width, size), fitted: true }
}
