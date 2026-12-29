import { beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-640: an SVG with its own width/height is scaled to the box set in the
// designer, and a design whose artwork file can't be loaded isn't drawn
// without it: the PDF stops with a clear message. Made-up ids only.

const seen = vi.hoisted(() => ({ svgs: [] as string[] }))
vi.mock('server-only', () => ({}))
vi.mock('svg-to-pdfkit', async importOriginal => {
  const real = (await importOriginal<{ default: (...a: unknown[]) => void }>()).default
  return { default: (doc: unknown, svg: string, ...rest: unknown[]) => { seen.svgs.push(svg); return real(doc, svg, ...rest) } }
})

const TYPE = '22222222-2222-4222-8222-222222222222'
const SVG_PATH = `designs/${TYPE}/33333333-3333-4333-8333-333333333333.svg`
const PNG_PATH = `designs/${TYPE}/44444444-4444-4444-8444-444444444444.png`

const loadedType = { id: TYPE, name: 'ZZ Course', code: 'ZZ', issuing_body: 'ZZ Body', validity_value: 1, validity_unit: 'years' }
const route = vi.hoisted(() => ({ assets: {} as Record<string, Buffer | null> }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: async () => ({ data: true }) }) }))
vi.mock('@/lib/certifications.server', () => ({ loadType: async () => loadedType }))
vi.mock('@/lib/designs.server', () => ({ BUCKET: 'certification-files', assetLoader: () => async (p: string) => route.assets[p] ?? null }))
// Issuing: the certificate and its saved design, read with the admin client.
const issue = vi.hoisted(() => ({ design: null as unknown, uploads: [] as string[] }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const q: Record<string, unknown> = {}
      q.select = () => q
      q.eq = () => q
      q.maybeSingle = async () => ({
        data: table === 'certificates'
          ? { id: 'c1', holder_id: 'h1', type_id: TYPE, achieved_on: '2025-06-01', expires_on: null, certificate_number: 'HMM-ZZ-2025-000001', design_version: 1, pdf_path: null,
              holder: { full_name: 'ZZ Holder', clubs: { name: 'ZZ Club' } }, type: { name: 'ZZ Course', code: 'ZZ', issuing_body: 'ZZ Body' } }
          : { design: issue.design },
      })
      q.update = () => ({ eq: async () => ({ error: null }) })
      return q
    },
    storage: { from: () => ({ upload: async (p: string) => { issue.uploads.push(p); return { error: null } }, remove: async () => ({ error: null }) }) },
  }),
}))

import { defaultDesign, sampleValues, type Design } from '@/lib/certificate-design'
import { ARTWORK_MISSING_MESSAGE, CertificateArtworkMissingError, renderCertificatePdf, svgScaledToBox } from '@/lib/certificate-pdf.server'
import { POST } from '@/app/(dashboard)/super-admin/certifications/[id]/design/pdf/route'
import { issueCertificatePdf } from '@/lib/certificate-issue.server'

const BIG = '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1000"><rect width="2000" height="1000" stroke-width="4" fill="#F4AC1E"/></svg>'
const values = sampleValues(loadedType as never)

function withImage(src: string): Design {
  const d = defaultDesign()
  d.items.push({ id: 'art', kind: 'image', src, name: 'art', x: 40, y: 70, w: 20, aspect: 0.5 })
  return d
}

beforeEach(() => { seen.svgs = []; route.assets = {}; issue.uploads = [] })

describe('svgScaledToBox', () => {
  it('replaces the root width/height with a viewBox made from them', () => {
    const out = svgScaledToBox(BIG)
    expect(out).toMatch(/<svg viewBox="0 0 2000 1000" xmlns="http:\/\/www\.w3\.org\/2000\/svg">/)
    // Only the root changes: the rect keeps its own sizes.
    expect(out).toContain('<rect width="2000" height="1000" stroke-width="4"')
    expect(out.startsWith('<?xml version="1.0"?>\n')).toBe(true)
  })

  it('keeps an existing viewBox and drops the root width/height', () => {
    expect(svgScaledToBox(`<svg width='300px' viewBox="0 0 50 25" height='150px'><g/></svg>`)).toBe('<svg viewBox="0 0 50 25"><g/></svg>')
  })

  it('turns units into SVG user units', () => {
    expect(svgScaledToBox('<svg width="25.4mm" height="1in"></svg>')).toBe('<svg viewBox="0 0 96 96"></svg>')
    expect(svgScaledToBox('<svg width="30pt" height="15pt"></svg>')).toBe('<svg viewBox="0 0 40 20"></svg>')
  })

  it('leaves an SVG alone when there is nothing to scale from', () => {
    for (const svg of ['<svg width="100%" height="100%"><g/></svg>', '<svg><g/></svg>', 'not an svg']) expect(svgScaledToBox(svg)).toBe(svg)
  })

  it('doesn’t touch stroke-width or other attributes on the root', () => {
    expect(svgScaledToBox('<svg stroke-width="2" width="10" height="20" fill="red">')).toBe('<svg viewBox="0 0 10 20" stroke-width="2" fill="red">')
  })
})

describe('renderCertificatePdf', () => {
  it('draws an SVG scaled to its box (no width/height of its own)', async () => {
    const pdf = await renderCertificatePdf(withImage(SVG_PATH), values, async () => Buffer.from(BIG))
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(seen.svgs).toHaveLength(1)
    expect(seen.svgs[0]).toMatch(/^[^]*<svg viewBox="0 0 2000 1000" xmlns="http:\/\/www\.w3\.org\/2000\/svg">/)
  })

  it('a missing image stops the PDF with the message', async () => {
    await expect(renderCertificatePdf(withImage(PNG_PATH), values, async () => null)).rejects.toThrow(CertificateArtworkMissingError)
    await expect(renderCertificatePdf(withImage(SVG_PATH), values, async () => null)).rejects.toThrow(ARTWORK_MISSING_MESSAGE)
  })

  it('a missing template background stops the PDF too', async () => {
    const d: Design = { ...defaultDesign(), source: 'template', bg: PNG_PATH }
    await expect(renderCertificatePdf(d, values, async () => null)).rejects.toThrow(ARTWORK_MISSING_MESSAGE)
  })

  it('a loader that fails counts as missing', async () => {
    await expect(renderCertificatePdf(withImage(SVG_PATH), values, async () => { throw new Error('ZZ storage down') })).rejects.toThrow(ARTWORK_MISSING_MESSAGE)
  })

  it('a design without artwork is drawn as before', async () => {
    const pdf = await renderCertificatePdf(defaultDesign(), values, async () => null)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  })
})

describe('the designer’s sample PDF', () => {
  const post = (design: Design) => POST(
    new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ design, placeholders: false }) }),
    { params: Promise.resolve({ id: TYPE }) },
  )

  it('missing artwork: the message, not a PDF without it', async () => {
    const res = await post(withImage(SVG_PATH))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'Certificate artwork is missing. Please contact your administrator.' })
  })

  it('artwork found: the PDF', async () => {
    route.assets[SVG_PATH] = Buffer.from(BIG)
    const res = await post(withImage(SVG_PATH))
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('application/pdf')
  })
})

describe('issuing a certificate PDF', () => {
  it('missing artwork: the message, and no file is stored', async () => {
    issue.design = withImage(SVG_PATH)
    expect(await issueCertificatePdf('c1')).toEqual({ error: ARTWORK_MISSING_MESSAGE })
    expect(issue.uploads).toEqual([])
  })

  it('artwork found: the PDF is stored', async () => {
    issue.design = withImage(SVG_PATH)
    route.assets[SVG_PATH] = Buffer.from(BIG)
    expect(await issueCertificatePdf('c1')).toEqual({ ok: true })
    expect(issue.uploads).toHaveLength(1)
  })
})
