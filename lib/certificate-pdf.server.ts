import 'server-only'
// Draws a certificate design as an A4 PDF (Stories 10.3 Sc09, 10.5 Sc04, 10.6).
// Uses the same model and measurements as the on-screen preview
// (lib/certificate-design.ts) and the same font files the preview loads
// (public/fonts/cert), so the PDF matches what the designer shows.
// Sinhala and Tamil are shaped by pdfkit's font engine (fontkit); each text box
// is split into runs so those letters use the Noto Sinhala/Tamil fonts.

import fs from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import SVGtoPDF from 'svg-to-pdfkit'
import {
  FRAMES, LINE_HEIGHT, PAGE_BACKGROUND, RULE_COLOR_OVER, RULE_GAP, RULE_WIDTH, UPPER_TRACKING,
  colorValue, fillPlaceholders, orientationOf, pageSize,
  type Design, type PlaceholderValues, type Script, type TextItem,
} from '@/lib/certificate-design'
import { layoutTextItem, lineWidth, type MeasureEm, type TextLayout } from '@/lib/certificate-fit'

const FONT_DIR = path.join(process.cwd(), 'public', 'fonts', 'cert')
const FILES: Record<string, string> = {
  'latin-serif-400-n': 'NotoSerif-Regular.ttf', 'latin-serif-700-n': 'NotoSerif-Bold.ttf',
  'latin-serif-400-i': 'NotoSerif-Italic.ttf', 'latin-serif-700-i': 'NotoSerif-BoldItalic.ttf',
  'latin-sans-400-n': 'NotoSans-Regular.ttf', 'latin-sans-700-n': 'NotoSans-Bold.ttf',
  'latin-sans-400-i': 'NotoSans-Italic.ttf', 'latin-sans-700-i': 'NotoSans-BoldItalic.ttf',
  // Sinhala and Tamil have no italic; the preview turns off fake italics to match.
  'sinhala-400': 'NotoSansSinhala-Regular.ttf', 'sinhala-700': 'NotoSansSinhala-Bold.ttf',
  'tamil-400': 'NotoSansTamil-Regular.ttf', 'tamil-700': 'NotoSansTamil-Bold.ttf',
}
let fontCache: Map<string, Buffer> | null = null
function fonts(): Map<string, Buffer> {
  if (!fontCache) fontCache = new Map(Object.entries(FILES).map(([k, f]) => [k, fs.readFileSync(path.join(FONT_DIR, f))]))
  return fontCache
}
function fontKey(script: Script, it: Pick<TextItem, 'font' | 'weight' | 'italic'>): string {
  return script === 'latin' ? `latin-${it.font}-${it.weight}-${it.italic ? 'i' : 'n'}` : `${script}-${it.weight}`
}

export type AssetLoader = (storagePath: string) => Promise<Buffer | null>

// HMM-640: a design whose artwork file (background or image) can't be loaded
// isn't drawn without it; the caller shows this message instead.
export const ARTWORK_MISSING_MESSAGE = 'Certificate artwork is missing. Please contact your administrator.'
export class CertificateArtworkMissingError extends Error {
  constructor() {
    super(ARTWORK_MISSING_MESSAGE)
    this.name = 'CertificateArtworkMissingError'
  }
}

// Every artwork file the design uses, loaded before anything is drawn.
async function loadArtwork(design: Design, loadAsset: AssetLoader): Promise<Map<string, Buffer>> {
  const paths = new Set<string>()
  if (design.source === 'template' && design.bg) paths.add(design.bg)
  for (const it of design.items) if (it.kind === 'image') paths.add(it.src)
  const out = new Map<string, Buffer>()
  await Promise.all([...paths].map(async p => {
    const buf = await loadAsset(p).catch(() => null)
    if (!buf) throw new CertificateArtworkMissingError()
    out.set(p, buf)
  }))
  return out
}

// SVG length units in CSS pixels (the SVG user unit), for a viewBox made from width/height.
const SVG_UNIT: Record<string, number> = { '': 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 }
function svgLength(value: string | undefined): number | null {
  const m = value?.trim().match(/^([0-9]*\.?[0-9]+(?:e[-+]?[0-9]+)?)\s*(px|pt|pc|mm|cm|in)?$/i)
  if (!m) return null
  const n = parseFloat(m[1]) * SVG_UNIT[(m[2] ?? '').toLowerCase()]
  return n > 0 ? n : null
}

/**
 * HMM-640: an SVG whose root sets its own width/height was drawn at that size
 * instead of the box set in the designer. The root's width and height are
 * replaced by a viewBox (made from them when there is none), so the artwork
 * scales to the box. Anything else in the file is left as it is.
 */
export function svgScaledToBox(svg: string): string {
  const root = svg.match(/<svg\b[^>]*>/i)
  if (!root) return svg
  const tag = root[0]
  const attr = (name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))
  const value = (name: string) => { const m = attr(name); return m ? (m[1] ?? m[2]) : undefined }
  let next = tag
  if (!attr('viewBox')) {
    const w = svgLength(value('width')), h = svgLength(value('height'))
    // Without a viewBox and without a usable width and height (e.g. "100%"), there's nothing to scale from.
    if (!w || !h) return svg
    next = next.replace(/^<svg\b/i, `<svg viewBox="0 0 ${w} ${h}"`)
  }
  next = next.replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
  return svg.slice(0, root.index) + next + svg.slice(root.index! + tag.length)
}

export async function renderCertificatePdf(design: Design, values: PlaceholderValues, loadAsset: AssetLoader): Promise<Buffer> {
  // Throws CertificateArtworkMissingError before any drawing starts.
  const artwork = await loadArtwork(design, loadAsset)
  const orient = orientationOf(design)
  const { w: W, h: H } = pageSize(orient)
  const doc = new PDFDocument({ size: [W, H], margin: 0, autoFirstPage: true, info: { Title: values.certification_name || 'Certificate', Producer: 'Healing Minds Matter' } })
  for (const [k, buf] of fonts()) doc.registerFont(k, buf)
  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  const finished = new Promise<Buffer>(resolve => doc.on('end', () => resolve(Buffer.concat(chunks))))

  // Page and frame
  doc.rect(0, 0, W, H).fill(design.source === 'template' ? PAGE_BACKGROUND.template : PAGE_BACKGROUND.layout)
  if (design.source === 'template' && design.bg) {
    doc.image(artwork.get(design.bg)!, 0, 0, { width: W, height: H })
  } else if (design.source === 'layout') {
    for (const s of FRAMES[design.layout]) {
      const color = s.color === 'c1' ? design.c1 : design.c2
      if (s.kind === 'rect') {
        const lw = (s.width / 100) * W
        const off = (s.inset / 100) * W + lw / 2
        doc.save().lineWidth(lw).strokeColor(color).rect(off, off, W - 2 * off, H - 2 * off).stroke().restore()
      } else {
        doc.rect((s.x / 100) * W, (s.y / 100) * H, (s.w / 100) * W, (s.h / 100) * H).fill(color)
      }
    }
  }

  for (const it of design.items) {
    const x = (it.x / 100) * W
    const y = (it.y / 100) * H
    const width = (it.w / 100) * W
    if (it.kind === 'image') {
      const buf = artwork.get(it.src)!
      if (it.src.endsWith('.svg')) {
        SVGtoPDF(doc, svgScaledToBox(buf.toString('utf8')), x, y, { width, height: width * it.aspect, assumePt: true })
      } else {
        doc.image(buf, x, y, { width, height: width * it.aspect })
      }
      continue
    }
    drawText(doc, it, design, values, x, y, width, W, H)
  }

  doc.end()
  return finished
}

type Doc = InstanceType<typeof PDFDocument>

function measurer(doc: Doc, it: TextItem): MeasureEm {
  return (script, text) => {
    doc.font(fontKey(script, it)).fontSize(1000)
    return doc.widthOfString(text) / 1000
  }
}

// Where each text box's lines go and at what size, without drawing anything.
export function certificateTextLayout(design: Design, values: PlaceholderValues): Map<string, TextLayout> {
  const { w: W, h: H } = pageSize(orientationOf(design))
  const doc = new PDFDocument({ size: [W, H], margin: 0 })
  for (const [k, buf] of fonts()) doc.registerFont(k, buf)
  const out = new Map<string, TextLayout>()
  for (const it of design.items) if (it.kind === 'text') out.set(it.id, layoutTextItem(it, design, values, measurer(doc, it), W, H))
  doc.end()
  return out
}

function drawText(doc: Doc, it: TextItem, design: Design, values: PlaceholderValues, x: number, y: number, width: number, W: number, H: number) {
  if (!fillPlaceholders(it.text, values).trim()) return
  // Line breaks and the size (smaller for a long name) come from lib/certificate-fit.ts,
  // which the preview uses too. Lines are drawn here rather than by pdfkit, because a
  // line can mix fonts (Latin, Sinhala, Tamil) and pdfkit can't wrap or centre mixed
  // fonts together.
  const { size, lines } = layoutTextItem(it, design, values, measurer(doc, it), W, H)
  const color = colorValue(it.color, design)
  const tracking = it.upper ? UPPER_TRACKING * size : 0

  let top = y
  if (it.line === 'over') {
    const rw = (RULE_WIDTH.over / 100) * W
    doc.save().lineWidth(rw).strokeColor(RULE_COLOR_OVER).moveTo(x, y + rw / 2).lineTo(x + width, y + rw / 2).stroke().restore()
    top += rw + RULE_GAP * size
  }

  // Every line is LINE_HEIGHT × size tall with the Latin font's glyphs centred in
  // it, as CSS does; all pieces of a line share that baseline.
  const metrics = (key: string) => {
    doc.font(key).fontSize(size)
    const f = (doc as unknown as { _font: { ascender: number; descender: number } })._font
    return { asc: (f.ascender / 1000) * size, desc: (f.descender / 1000) * size }
  }
  const latin = metrics(fontKey('latin', it))
  const lineH = LINE_HEIGHT * size
  const baselineOffset = (lineH - (latin.asc - latin.desc)) / 2 + latin.asc
  const ascOf = new Map<string, number>()

  doc.fillColor(color)
  lines.forEach((line, li) => {
    const lw = lineWidth(line, size)
    let cx = it.align === 'center' ? x + (width - lw) / 2 : it.align === 'right' ? x + width - lw : x
    const baseline = top + li * lineH + baselineOffset
    for (const p of line) {
      const key = fontKey(p.script, it)
      if (!ascOf.has(key)) ascOf.set(key, metrics(key).asc)
      doc.font(key).fontSize(size).fillColor(color)
      // pdfkit adds the letter spacing after every glyph, the last one too, matching p.em.
      doc.text(p.text, cx, baseline - ascOf.get(key)!, { lineBreak: false, characterSpacing: tracking })
      cx += p.em * size
    }
  })
  const textBottom = top + lines.length * lineH
  if (it.line === 'under') {
    const rw = (RULE_WIDTH.under / 100) * W
    const ry = textBottom + RULE_GAP * size + rw / 2
    doc.save().lineWidth(rw).strokeColor(design.c2).moveTo(x, ry).lineTo(x + width, ry).stroke().restore()
  }
}
