import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-477 — Story 10.15 Sc01 "Enforced everywhere":
//  1. adding or replacing an official certificate's attachment needs
//     certifications.attachments.manage (server + database);
//  2. certification types are readable only with types.view, award, or a
//     visible certificate of that type (database).
// Made-up ids and data only.

const HOLDER = '11111111-1111-4111-8111-111111111111'
const TYPE = '22222222-2222-4222-8222-222222222222'
const CERT = '33333333-3333-4333-8333-333333333333'

const s = vi.hoisted(() => ({
  perms: new Set<string>(),
  inScope: true,
  uploads: [] as string[],
  inserts: [] as Record<string, unknown>[],
  edits: [] as Record<string, unknown>[],
  rpcs: [] as string[],
}))

// A chainable stand-in for the Supabase query builder: every filter returns the
// builder; maybeSingle/single and awaiting give the table's made-up rows.
function query(table: string) {
  const rows: Record<string, unknown> = {
    certification_type_statuses: { id: TYPE, name: 'ZZ Test Type', status: 'active', offered_from: '2020-01-01', offered_until: null },
    certificate_statuses: { holder_id: HOLDER, type_id: TYPE, achieved_on: '2025-01-01', format: 'physical', attachment_path: null, removed_at: null, certificate_number: null, design_version: null },
  }
  const b: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'in', 'order']) b[m] = () => b
  b.maybeSingle = async () => ({ data: rows[table] ?? null })
  b.then = (ok: (v: unknown) => void) => ok({ data: [] })
  b.insert = (row: Record<string, unknown>) => {
    s.inserts.push(row)
    return { select: () => ({ single: async () => ({ data: { id: CERT, certificate_number: null }, error: null }) }) }
  }
  return b
}

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/certificate-issue.server', () => ({ currentDesignVersions: vi.fn(async () => ({})), issueCertificatePdf: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: query,
    storage: { from: () => ({
      upload: async (path: string) => { s.uploads.push(path); return { error: null } },
      remove: async () => ({ error: null }),
    }) },
  }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: query,
    rpc: async (fn: string, args: Record<string, unknown>) => {
      s.rpcs.push(fn === 'cert_can' ? `cert_can:${args.p_permission}` : fn)
      if (fn === 'cert_can') return { data: s.perms.has(args.p_permission as string) }
      if (fn === 'cert_in_scope') return { data: s.inScope }
      if (fn === 'edit_certificate') { s.edits.push(args); return { error: null } }
      return { data: null }
    },
  }),
}))

import { addCertificateAction, editCertificateAction } from '@/actions/certificates'

const pdf = () => new File([Buffer.from('%PDF-1.4 made-up test file')], 'ZZ-test.pdf', { type: 'application/pdf' })

function addForm(withFile: boolean) {
  const f = new FormData()
  f.set('holder_id', HOLDER); f.set('type_id', TYPE); f.set('achieved_on', '2025-06-01'); f.set('format', 'physical')
  if (withFile) f.set('attachment', pdf())
  return f
}
function editForm(opts: { withFile: boolean; achievedOn?: string }) {
  const f = new FormData()
  f.set('certificate_id', CERT); f.set('reason', 'ZZ test correction'); f.set('format', 'physical')
  f.set('achieved_on', opts.achievedOn ?? '2025-01-01')
  if (opts.withFile) f.set('attachment', pdf())
  return f
}

const NO_ATTACH = /permission to add or replace certificate attachments/

beforeEach(() => {
  s.perms = new Set(['certifications.award', 'certifications.official.edit', 'certifications.attachments.manage'])
  s.inScope = true
  s.uploads = []; s.inserts = []; s.edits = []; s.rpcs = []
})

describe('add official certificate — attachments permission (HMM-477)', () => {
  it('with a file but without Manage certificate attachments → refused, nothing uploaded or saved', async () => {
    s.perms.delete('certifications.attachments.manage')
    const r = await addCertificateAction(null, addForm(true))
    expect(r?.error).toMatch(NO_ATTACH)
    expect(s.uploads).toEqual([])
    expect(s.inserts).toEqual([])
  })
  it('without a file and without the permission → still saved (no attachment)', async () => {
    s.perms.delete('certifications.attachments.manage')
    const r = await addCertificateAction(null, addForm(false))
    expect(r?.success).toBe(true)
    expect(s.inserts).toHaveLength(1)
    expect(s.inserts[0].attachment_path).toBeNull()
    expect(s.rpcs).not.toContain('cert_can:certifications.attachments.manage')
  })
  it('with a file and the permission → uploaded into the holder’s folder and saved', async () => {
    const r = await addCertificateAction(null, addForm(true))
    expect(r?.success).toBe(true)
    expect(s.uploads).toHaveLength(1)
    expect(s.uploads[0]).toMatch(new RegExp(`^certificates/${HOLDER}/`))
    expect(s.inserts[0].attachment_path).toBe(s.uploads[0])
  })
  it('club scope still holds: out-of-scope person → refused before the attachment check', async () => {
    s.inScope = false
    const r = await addCertificateAction(null, addForm(true))
    expect(r?.error).toMatch(/permission to add certificates for this person/)
    expect(s.uploads).toEqual([])
  })
  it('Manage certificate attachments alone does not allow adding certificates', async () => {
    s.perms = new Set(['certifications.attachments.manage'])
    const r = await addCertificateAction(null, addForm(true))
    expect(r?.error).toMatch(/permission to add certificates/)
    expect(s.uploads).toEqual([])
  })
})

describe('edit official certificate — attachments permission (HMM-477)', () => {
  it('replacing the file without Manage certificate attachments → refused, nothing uploaded or changed', async () => {
    s.perms.delete('certifications.attachments.manage')
    const r = await editCertificateAction(null, editForm({ withFile: true }))
    expect(r?.error).toMatch(NO_ATTACH)
    expect(s.uploads).toEqual([])
    expect(s.edits).toEqual([])
  })
  it('changing only the date without the permission → still saved, attachment untouched', async () => {
    s.perms.delete('certifications.attachments.manage')
    const r = await editCertificateAction(null, editForm({ withFile: false, achievedOn: '2025-02-01' }))
    expect(r?.success).toBe(true)
    expect(s.edits).toHaveLength(1)
    expect(s.edits[0].p_attachment_path).toBeNull()
  })
  it('replacing the file with the permission → uploaded and saved', async () => {
    const r = await editCertificateAction(null, editForm({ withFile: true }))
    expect(r?.success).toBe(true)
    expect(s.uploads).toHaveLength(1)
    expect(s.edits[0].p_attachment_path).toBe(s.uploads[0])
  })
  it('without Edit official certificates → refused even with the attachments permission', async () => {
    s.perms.delete('certifications.official.edit')
    const r = await editCertificateAction(null, editForm({ withFile: true }))
    expect(r?.error).toMatch(/permission to edit this certificate/)
    expect(s.uploads).toEqual([])
  })
})

// The database side, read from the migration file (as lib/permissions-catalog.test.ts does).
describe('database rules (migration 20261208000001)', () => {
  const dir = join(process.cwd(), 'supabase', 'migrations')
  const file = '20261208000001_cert_attachments_and_types_view_permissions.sql'
  const sql = readFileSync(join(dir, file), 'utf8')
  const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n')
  const later = readdirSync(dir).filter(f => f.endsWith('.sql') && f > file)

  it('the trigger checks attachments.manage on insert with a file and on attachment changes', () => {
    expect(code).toMatch(/CREATE OR REPLACE FUNCTION public\.certificates_attachments_permission\(\)/)
    expect(code).toMatch(/TG_OP = 'INSERT' AND NEW\.attachment_path IS NOT NULL/)
    expect(code).toMatch(/NEW\.attachment_path IS DISTINCT FROM OLD\.attachment_path/)
    expect(code).toMatch(/NOT public\.cert_can\('certifications\.attachments\.manage'\)[\s\S]*RAISE EXCEPTION/)
    expect(code).toMatch(/CREATE TRIGGER trg_certificates_attachments BEFORE INSERT OR UPDATE OF attachment_path ON public\.certificates/)
  })
  it('only system writes and old-form copies skip the check', () => {
    expect(code).toMatch(/IF public\.cert_is_system\(\) OR public\.cert_legacy\(\) THEN RETURN NEW; END IF;/)
  })
  it('the trigger function is not callable by clients', () => {
    expect(code).toMatch(/REVOKE ALL ON FUNCTION public\.certificates_attachments_permission\(\) FROM PUBLIC, anon, authenticated/)
  })
  it('self-reported certificates are left alone (holders’ own uploads)', () => {
    expect(code).not.toMatch(/ON public\.self_reported_certificates/)
    expect(code).not.toMatch(/storage\.objects/)
  })
  it('types are no longer readable by any signed-in user', () => {
    expect(code).toMatch(/DROP POLICY IF EXISTS "certification_types: read" ON public\.certification_types/)
    const policy = code.slice(code.indexOf('CREATE POLICY "certification_types: read"'))
    expect(policy).not.toMatch(/auth\.uid\(\) IS NOT NULL/)
    expect(policy).toMatch(/cert_can\('certifications\.types\.view'\)/)
  })
  it('types stay readable for Add official certificates and for types of visible certificates (Gatekeepers’ own)', () => {
    const policy = code.slice(code.indexOf('CREATE POLICY "certification_types: read"'))
    expect(policy).toMatch(/cert_can\('certifications\.award'\)/)
    expect(policy).toMatch(/EXISTS \(SELECT 1 FROM public\.certificates c WHERE c\.type_id = certification_types\.id\)/)
  })
  it('no later migration reopens the types read policy', () => {
    for (const f of later) expect(readFileSync(join(dir, f), 'utf8')).not.toMatch(/"certification_types: read"/)
  })
  it('role defaults still give Champions types.view and attachments.manage, Gatekeepers neither', () => {
    const defaults = readFileSync(join(dir, '20261103000001_certification_role_defaults.sql'), 'utf8')
    const champion = defaults.slice(defaults.indexOf("('champion'"), defaults.indexOf("('gatekeeper'"))
    const gatekeeper = defaults.slice(defaults.indexOf("('gatekeeper'"))
    expect(champion).toContain("'certifications.types.view'")
    expect(champion).toContain("'certifications.attachments.manage'")
    expect(gatekeeper.split(')')[0]).not.toMatch(/types\.view|attachments\.manage/)
  })
})
