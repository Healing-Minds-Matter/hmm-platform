import { beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-538 (tracker change B): adding one certification to several people as
// Digital or Both must follow the same rules as adding it to one person
// (Story 10.5 Sc01, Sc04, Sc07; Story 10.4 Sc02): the type's current design
// version is saved with each certificate, so the database numbers it, and its
// PDF is made. Physical awards, single awards and the permission and scope
// checks stay as they were. Made-up ids and ZZ names only.

const TYPE = '22222222-2222-4222-8222-222222222222'
const P1 = '11111111-1111-4111-8111-111111111111'
const P2 = '11111111-1111-4111-8111-111111111112'
const P3 = '11111111-1111-4111-8111-111111111113'

const s = vi.hoisted(() => ({
  perms: new Set<string>(),
  outOfScope: new Set<string>(),
  designs: {} as Record<string, number>,
  current: [] as { holder_id: string; achieved_on: string }[],
  inserts: [] as Record<string, unknown>[],
  rpcs: [] as string[],
  pdfs: [] as string[],
  pdfFails: new Set<string>(),
  saved: new Map<string, { name: string; number: string | null }>(),
  readBack: 0,   // HMM-634: times a new row was read back with the user's own client   // HMM-634: the id the action chose → cert-n
  pdfActive: 0,
  pdfPeak: 0,
}))

// Stands in for the database: like trg_certificates, a certificate saved with a
// design version gets a number; one saved without gets none.
function query(table: string) {
  const b: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'in', 'is', 'order']) b[m] = () => b
  b.maybeSingle = async () => ({
    data: table === 'certification_type_statuses'
      ? { id: TYPE, name: 'ZZ Course', status: 'active', offered_from: '2020-01-01', offered_until: null }
      : null,
  })
  b.then = (ok: (v: unknown) => void) => ok({
    data: table === 'profiles'
      ? [{ id: P1, full_name: 'ZZ One' }, { id: P2, full_name: 'ZZ Two' }, { id: P3, full_name: 'ZZ Three' }]
      : table === 'certificate_statuses' ? s.current : [],
  })
  b.insert = (row: Record<string, unknown>) => {
    s.inserts.push(row)
    const n = s.inserts.length
    const saved = { id: `cert-${n}`, certificate_number: row.design_version != null ? `HMM-ZZ-2025-${String(n).padStart(6, '0')}` : null }
    if (typeof row.id === 'string') s.saved.set(row.id, { name: saved.id, number: saved.certificate_number })
    return {
      select: () => { s.readBack++; return { single: async () => ({ data: saved, error: null }) } },
      then: (ok: (v: unknown) => void) => ok({ error: null }),
    }
  }
  return b
}

// HMM-634: the admin client reads the current dates and the new certificate's number.
function adminQuery(table: string) {
  if (table !== 'certificates') return query(table)
  let id = ''
  const b: Record<string, unknown> = {}
  b.select = () => b
  b.eq = (_col: string, v: string) => { id = v; return b }
  b.maybeSingle = async () => ({ data: { certificate_number: s.saved.get(id)?.number ?? null } })
  return b
}

const client = {
  from: query,
  rpc: async (fn: string, args: Record<string, unknown>) => {
    s.rpcs.push(fn === 'cert_can' ? `cert_can:${args.p_permission}` : fn)
    if (fn === 'cert_can') return { data: s.perms.has(args.p_permission as string) }
    if (fn === 'cert_in_scope') return { data: !s.outOfScope.has(args.p_holder as string) }
    return { data: null }
  },
}

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/auth/guards.server', () => ({ requireUser: vi.fn(async () => ({ ok: true, caller: { supabase: client } })) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: adminQuery, storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) } }) }))
vi.mock('@/lib/certificate-issue.server', () => ({
  currentDesignVersions: vi.fn(async (ids: string[]) => Object.fromEntries(ids.filter(id => s.designs[id]).map(id => [id, s.designs[id]]))),
  issueCertificatePdf: vi.fn(async (chosenId: string) => {
    const id = s.saved.get(chosenId)?.name ?? chosenId
    s.pdfActive++; s.pdfPeak = Math.max(s.pdfPeak, s.pdfActive)
    await new Promise(r => setTimeout(r, 1))
    s.pdfActive--
    s.pdfs.push(id)
    return s.pdfFails.has(id) ? { error: 'ZZ drawing failed.' } : { ok: true }
  }),
}))

import { addCertificateAction, addCertificateToManyAction } from '@/actions/certificates'

const SUPER_ADMIN = ['certifications.award', 'certifications.digital.generate']
const CHAMPION = ['certifications.award', 'certifications.digital.generate']   // the Champion default role grants both

function bulkForm(format: string, holders = [P1, P2]) {
  const f = new FormData()
  for (const h of holders) f.append('holder_ids', h)
  f.set('type_id', TYPE); f.set('achieved_on', '2025-06-01'); f.set('format', format)
  return f
}
function singleForm(format: string) {
  const f = new FormData()
  f.set('holder_id', P1); f.set('type_id', TYPE); f.set('achieved_on', '2025-06-01'); f.set('format', format)
  return f
}

beforeEach(() => {
  s.perms = new Set(SUPER_ADMIN); s.outOfScope = new Set(); s.designs = { [TYPE]: 3 }; s.current = []
  s.inserts = []; s.rpcs = []; s.pdfs = []; s.pdfFails = new Set(); s.saved = new Map(); s.readBack = 0; s.pdfActive = 0; s.pdfPeak = 0
})

describe('Adding a certification to several people as Digital or Both', () => {
  for (const format of ['digital', 'both']) {
    it(`Super Admin, ${format}: each certificate gets the current design version, a number and a PDF`, async () => {
      const state = await addCertificateToManyAction(null, bulkForm(format))
      expect(s.inserts).toEqual([
        expect.objectContaining({ holder_id: P1, format, design_version: 3 }),
        expect.objectContaining({ holder_id: P2, format, design_version: 3 }),
      ])
      expect(s.pdfs.sort()).toEqual(['cert-1', 'cert-2'])
      expect(state).toEqual({ done: [
        { name: 'ZZ One', ok: true, note: 'Certificate HMM-ZZ-2025-000001' },
        { name: 'ZZ Two', ok: true, note: 'Certificate HMM-ZZ-2025-000002' },
      ] })
    })

    it(`Champion, ${format}: their club's Gatekeepers get numbered certificates and PDFs; others are still refused`, async () => {
      s.perms = new Set(CHAMPION); s.outOfScope = new Set([P3])
      const state = await addCertificateToManyAction(null, bulkForm(format, [P1, P2, P3]))
      expect(s.inserts.map(r => [r.holder_id, r.design_version])).toEqual([[P1, 3], [P2, 3]])
      expect(s.pdfs.sort()).toEqual(['cert-1', 'cert-2'])
      expect(state).toEqual({ done: [
        { name: 'ZZ One', ok: true, note: 'Certificate HMM-ZZ-2025-000001' },
        { name: 'ZZ Two', ok: true, note: 'Certificate HMM-ZZ-2025-000002' },
        { name: 'ZZ Three', ok: false, note: 'You can’t add certificates for this person.' },
      ] })
    })
  }

  it('a renewal says Renewed as well as the certificate number', async () => {
    s.current = [{ holder_id: P1, achieved_on: '2024-01-01' }]
    const state = await addCertificateToManyAction(null, bulkForm('both', [P1]))
    expect(state).toEqual({ done: [{ name: 'ZZ One', ok: true, note: 'Renewed · Certificate HMM-ZZ-2025-000001' }] })
  })

  it('a type with no design is refused for Digital or Both, as for one person, and nothing is saved', async () => {
    s.designs = {}
    for (const format of ['digital', 'both']) {
      expect(await addCertificateToManyAction(null, bulkForm(format))).toEqual({ error: 'ZZ Course has no digital certificate design yet, so it can only be recorded as physical.' })
    }
    expect(s.inserts).toEqual([])
  })

  it('without "generate digital certificates" it is refused once, before anything is saved', async () => {
    s.perms = new Set(['certifications.award'])
    expect(await addCertificateToManyAction(null, bulkForm('digital'))).toEqual({ error: 'You don’t have permission to generate digital certificates.' })
    expect(s.inserts).toEqual([])
    expect(s.pdfs).toEqual([])
  })

  it('a PDF that fails leaves the certificate saved and numbered, and says how to re-issue it', async () => {
    s.pdfFails = new Set(['cert-2'])
    const state = await addCertificateToManyAction(null, bulkForm('digital'))
    expect(s.inserts).toHaveLength(2)
    expect(state).toEqual({ done: [
      { name: 'ZZ One', ok: true, note: 'Certificate HMM-ZZ-2025-000001' },
      { name: 'ZZ Two', ok: true, note: 'Certificate HMM-ZZ-2025-000002 was numbered, but its PDF couldn’t be made. Use Edit → re-issue the PDF.' },
    ] })
  })

  it('PDFs for a large session are made a few at a time, and all of them are made', async () => {
    const many = Array.from({ length: 10 }, (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`)
    await addCertificateToManyAction(null, bulkForm('digital', many))
    expect(s.pdfs).toHaveLength(10)
    expect(s.pdfPeak).toBeLessThanOrEqual(4)
  })
})

describe('Unchanged', () => {
  it('several people, Physical: no design version, no PDF, no design or digital permission check', async () => {
    s.perms = new Set(['certifications.award']); s.designs = {}
    const state = await addCertificateToManyAction(null, bulkForm('physical'))
    expect(s.inserts).toEqual([
      { holder_id: P1, type_id: TYPE, achieved_on: '2025-06-01', format: 'physical' },
      { holder_id: P2, type_id: TYPE, achieved_on: '2025-06-01', format: 'physical' },
    ])
    expect(s.pdfs).toEqual([])
    expect(s.rpcs).not.toContain('cert_can:certifications.digital.generate')
    expect(state).toEqual({ done: [{ name: 'ZZ One', ok: true, note: undefined }, { name: 'ZZ Two', ok: true, note: undefined }] })
  })

  it('several people without the award permission is refused before anything is saved', async () => {
    s.perms = new Set()
    expect(await addCertificateToManyAction(null, bulkForm('digital'))).toEqual({ error: 'You don’t have permission to add certificates.' })
    expect(s.inserts).toEqual([])
  })

  it('one person, Digital: design version, number and PDF as before', async () => {
    const state = await addCertificateAction(null, singleForm('digital'))
    expect(s.inserts).toEqual([expect.objectContaining({ holder_id: P1, design_version: 3 })])
    expect(s.pdfs).toEqual(['cert-1'])
    expect(state).toEqual({ success: true, message: 'ZZ Course added. Digital certificate HMM-ZZ-2025-000001 is ready.' })
  })

  it('one person, Digital with no design: refused with the same message', async () => {
    s.designs = {}
    expect(await addCertificateAction(null, singleForm('both'))).toEqual({ error: 'ZZ Course has no digital certificate design yet, so it can only be recorded as physical.' })
    expect(s.inserts).toEqual([])
  })

  it('one person, Physical: no design version and no PDF', async () => {
    const state = await addCertificateAction(null, singleForm('physical'))
    expect(s.inserts).toEqual([expect.objectContaining({ design_version: null })])
    expect(s.pdfs).toEqual([])
    expect(state).toEqual({ success: true, message: 'ZZ Course added.' })
  })
})

// HMM-634: a Champion may be allowed to add certificates but not to view them,
// and the database then refuses to hand a new row back. The action chooses the
// id itself, never reads the row back with the user's own client, and gets the
// number from the admin client.
describe('Adding without permission to view certificates', () => {
  it('one certificate, digital: saved with its own id, not read back, numbered', async () => {
    s.perms = new Set(CHAMPION)
    const state = await addCertificateAction(null, singleForm('digital'))
    expect(s.inserts).toHaveLength(1)
    expect(s.inserts[0].id).toMatch(/^[0-9a-f-]{36}$/)
    expect(s.readBack).toBe(0)
    expect(state).toEqual({ success: true, message: 'ZZ Course added. Digital certificate HMM-ZZ-2025-000001 is ready.' })
  })

  it('several people, digital: none read back, each numbered', async () => {
    s.perms = new Set(CHAMPION)
    const state = await addCertificateToManyAction(null, bulkForm('digital'))
    expect(s.readBack).toBe(0)
    expect(state?.done?.map(d => d.note)).toEqual(['Certificate HMM-ZZ-2025-000001', 'Certificate HMM-ZZ-2025-000002'])
  })

  it('several people: someone outside the Champion’s club is refused before their current certificate is looked at', async () => {
    s.perms = new Set(CHAMPION); s.outOfScope = new Set([P2]); s.current = [{ holder_id: P2, achieved_on: '2025-07-01' }]
    const state = await addCertificateToManyAction(null, bulkForm('physical'))
    expect(state?.done?.[1]).toEqual({ name: 'ZZ Two', ok: false, note: 'You can’t add certificates for this person.' })
  })
})
