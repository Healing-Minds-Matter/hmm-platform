import fs from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { defaultDesign, pageSize, sampleValues, type Design, type TextItem } from '@/lib/certificate-design'
import { lineWidth, textBlockHeight } from '@/lib/certificate-fit'
import { certificateTextLayout, renderCertificatePdf } from '@/lib/certificate-pdf.server'

const SEAL = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="#F4AC1E"/><text x="50" y="57" font-size="22" text-anchor="middle" fill="#012C51">HMM</text></svg>'
const values = sampleValues({ name: 'QPR Gatekeeper Training', code: 'QPR', issuing_body: 'QPR Institute', validity_value: 3, validity_unit: 'years' })

function sample(layout: Design['layout']): Design {
  const d = defaultDesign()
  d.layout = layout
  d.items.push(
    { id: 'si', kind: 'text', text: 'සහතිකය – ශ්‍රී ලංකාව', x: 10, y: 24, w: 80, size: 1.8, font: 'sans', weight: '700', italic: false, upper: false, align: 'center', color: 'c1', line: 'none' },
    { id: 'ta', kind: 'text', text: 'சான்றிதழ் – {full_name}', x: 10, y: 64, w: 80, size: 1.4, font: 'serif', weight: '400', italic: true, upper: false, align: 'center', color: 'dark', line: 'none' },
    { id: 'seal', kind: 'image', src: 'designs/x/seal.svg', name: 'seal.svg', x: 46, y: 68, w: 8, aspect: 1 },
  )
  return d
}

describe('renderCertificatePdf', () => {
  it.each(['classic', 'modern', 'portrait'] as const)('draws the %s layout with Sinhala, Tamil and an SVG image', async layout => {
    const pdf = await renderCertificatePdf(sample(layout), values, async p => (p.endsWith('.svg') ? Buffer.from(SEAL) : null))
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.length).toBeGreaterThan(5000)
    // Set CERT_PDF_OUT to a folder to look at the results.
    if (process.env.CERT_PDF_OUT) fs.writeFileSync(`${process.env.CERT_PDF_OUT}/sample-${layout}.pdf`, pdf)
  })
})

// HMM-623: long names shrink, then wrap, and never run into the text below.
describe('names of different lengths', () => {
  const names = [
    'ZZ Ana Silva',
    'ZZ Nadeesha Kumari Perera',
    'ZZ Wickramasinghe Arachchige Nadee Perera',
    'ZZ Wickramasinghe Arachchige Dona Nadeesha Kumari Perera Jayawardena Senanayake Bandaranayake',
    'ZZ වික්‍රමසිංහ ආරච්චිගේ දොන් නදීෂා කුමාරි පෙරේරා ජයවර්ධන',
    'ZZ சுப்பிரமணியம் கணேசமூர்த்தி தர்மலிங்கம் சிவகுமார் ராஜேந்திரன்',
  ]
  const design = defaultDesign()
  const { w: W, h: H } = pageSize('landscape')
  const box = design.items.find(i => i.id === 'name') as TextItem
  const body = design.items.find(i => i.id === 'body') as TextItem
  const base = (box.size / 100) * W

  it.each(names.map((n, i) => [i + 1, n] as const))('name %i fits its box and stays above the text below', async (i, name) => {
    const v = { ...values, full_name: name }
    const layout = certificateTextLayout(design, v)
    const l = layout.get('name')!
    expect(l.lines.length).toBeLessThanOrEqual(2)
    expect(l.size).toBeLessThanOrEqual(base)
    for (const line of l.lines) expect(lineWidth(line, l.size)).toBeLessThanOrEqual((box.w / 100) * W + 0.01)
    const bottom = (box.y / 100) * H + textBlockHeight(box, l.lines.length, l.size, W)
    expect(bottom).toBeLessThanOrEqual((body.y / 100) * H + 0.01)
    // The body, with the expiry date, is untouched.
    const b = layout.get('body')!
    expect(b.size).toBe((body.size / 100) * W)
    expect(b.lines.map(line => line.map(p => p.text).join('')).join(' ')).toContain(v.expiry_date)
    // Sinhala and Tamil letters use their own fonts.
    if (/[\u0D80-\u0DFF]/.test(name)) expect(l.lines.flat().some(p => p.script === 'sinhala')).toBe(true)
    if (/[\u0B80-\u0BFF]/.test(name)) expect(l.lines.flat().some(p => p.script === 'tamil')).toBe(true)

    const pdf = await renderCertificatePdf(design, v, async () => null)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    if (process.env.CERT_PDF_OUT) fs.writeFileSync(`${process.env.CERT_PDF_OUT}/name-${i}.pdf`, pdf)
  })

  it('keeps a short name at its designed size and shrinks or wraps longer ones', () => {
    const sizes = names.map(n => certificateTextLayout(design, { ...values, full_name: n }).get('name')!)
    expect(sizes[0].size).toBe(base)
    expect(sizes[0].lines).toHaveLength(1)
    expect(sizes[2].size).toBeLessThan(base)
    expect(sizes[2].lines).toHaveLength(1)
    expect(sizes[3].lines).toHaveLength(2)
  })
})
