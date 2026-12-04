import { beforeEach, describe, expect, it, vi } from 'vitest'

// Release step 20: server actions that used to rely on the database rules
// alone now ask the shared guard (lib/auth/guards.server.ts) first. Each action
// is called here as a forged request would call it, by the wrong kind of
// caller and by the right one. The guard itself is tested in lib/auth/guards.test.ts.

type Role = 'super_admin' | 'champion' | 'gatekeeper'

const h = vi.hoisted(() => ({
  // null = signed out / inactive / blocked: the guard refuses.
  caller: null as null | { id: string; role: Role; clubId: string | null },
  calls: [] as { table?: string; rpc?: string; op: string; args?: unknown }[],
  rows: {} as Record<string, Record<string, unknown>[]>,
  rpcResult: {} as Record<string, (args: Record<string, unknown>) => unknown>,
  unguardedClient: 0,
}))

// A fake Supabase client that records every call. Every builder method chains;
// awaiting it gives the table's rows (or what the test set for an update).
function fakeClient() {
  const from = (table: string) => {
    h.calls.push({ table, op: 'read' })
    const builder: Record<string, unknown> = {}
    const filter = () => builder
    const write = (op: string) => (args?: unknown) => { h.calls.push({ table, op, args }); return builder }
    for (const op of ['select', 'eq', 'neq', 'in', 'is', 'order', 'gt', 'gte', 'lt', 'lte', 'limit', 'range']) builder[op] = filter
    for (const op of ['update', 'insert']) builder[op] = write(op)
    const result = () => ({ data: h.rows[table] ?? [], error: null })
    builder.single = async () => ({ data: (h.rows[table] ?? [])[0] ?? null, error: null })
    builder.maybeSingle = builder.single
    builder.then = (resolve: (v: unknown) => unknown) => resolve(result())
    return builder
  }
  const rpc = async (name: string, args: Record<string, unknown>) => {
    h.calls.push({ rpc: name, op: 'rpc', args })
    const fn = h.rpcResult[name]
    return { data: fn ? fn(args) : null, error: null }
  }
  return { from, rpc, auth: { getUser: async () => ({ data: { user: h.caller ? { id: h.caller.id } : null } }) } }
}

vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/guards.server', () => {
  const denied = (message?: string) => ({ ok: false, reason: 'forbidden', message: message ?? 'You don’t have permission to do this.' })
  const signedOut = { ok: false, reason: 'inactive', message: 'Your account has been deactivated. Please contact your administrator.' }
  const ok = () => ({ ok: true, caller: { ...h.caller!, supabase: fakeClient() } })
  return {
    requireUser: vi.fn(async () => (h.caller ? ok() : signedOut)),
    requireRole: vi.fn(async (roles: Role[], message?: string) => {
      if (!h.caller) return signedOut
      return roles.includes(h.caller.role) ? ok() : denied(message)
    }),
  }
})
// Any action that still built its own client without asking the guard shows up here.
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => { h.unguardedClient++; return fakeClient() } }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    ...fakeClient(),
    auth: { admin: { getUserById: async () => { h.calls.push({ op: 'admin.getUserById' }); return { data: { user: null } } } } },
    storage: { from: () => ({ remove: vi.fn(), upload: vi.fn(), createSignedUrl: vi.fn() }) },
  }),
}))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn(async (entry: unknown) => { h.calls.push({ op: 'audit', args: entry }) }) }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('@/lib/certificate-issue.server', () => ({ currentDesignVersions: vi.fn(), issueCertificatePdf: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('NEXT_REDIRECT') }) }))

import { createClubAction, updateClubAction } from '@/actions/clubs'
import { getDashboardData, getOnboardingProgress, getUpcomingEvents } from '@/actions/dashboard'
import { getChampionDashboardData } from '@/actions/champion-dashboard'
import { addCertificateToManyAction, removeCertificateAction, restoreCertificateAction } from '@/actions/certificates'
import { removeSelfReportedAction, verifySelfReportedAction, withdrawSelfReportedAction } from '@/actions/self-reported'

const CLUB_A = '11111111-1111-4111-8111-111111111111'
const PERSON_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const PERSON_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const TYPE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const CERT_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'

const SUPER_ADMIN = { id: 'sa-1', role: 'super_admin' as const, clubId: null }
const CHAMPION = { id: 'ch-1', role: 'champion' as const, clubId: CLUB_A }
const GATEKEEPER = { id: 'gk-1', role: 'gatekeeper' as const, clubId: CLUB_A }

function form(fields: Record<string, string | string[]>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) for (const one of [v].flat()) f.append(k, one)
  return f
}
const writes = () => h.calls.filter(c => c.op !== 'read')
const audits = () => h.calls.filter(c => c.op === 'audit')

beforeEach(() => {
  h.caller = null
  h.calls = []
  h.rows = {}
  h.rpcResult = {}
  h.unguardedClient = 0
})

describe('Clubs: create and edit are Super Admin only', () => {
  const newClub = { club_code: 'ZZ-STEP20', name: 'ZZ Step 20 Club', location: 'Colombo' }
  const edit = { club_id: CLUB_A, name: 'ZZ Renamed', location: 'Kandy' }

  it.each([['a Champion', CHAMPION], ['a Gatekeeper', GATEKEEPER]])('refuses %s creating a club, before any database call', async (_label, who) => {
    h.caller = who
    const state = await createClubAction(null, form(newClub))
    expect(state?.error).toBe('Only Super Admins can add clubs.')
    expect(state?.values?.name).toBe('ZZ Step 20 Club')
    expect(h.calls).toEqual([])
  })

  it('refuses a deactivated or signed-out caller creating a club', async () => {
    const state = await createClubAction(null, form(newClub))
    expect(state?.error).toBe('Your account has been deactivated. Please contact your administrator.')
    expect(h.calls).toEqual([])
  })

  it('lets a Super Admin create a club, recorded as them', async () => {
    h.caller = SUPER_ADMIN
    // The fake returns the same rows for the existing-clubs list and the insert:
    // a club with another name and code, whose id stands in for the new one.
    h.rows = { clubs: [{ id: 'new-club', name: 'Other', club_code: 'OTHER' }] }
    expect(await createClubAction(null, form(newClub))).toEqual({ success: true })
    expect(h.calls).toContainEqual(expect.objectContaining({ table: 'clubs', op: 'insert', args: expect.objectContaining({ created_by: 'sa-1' }) }))
    expect(audits()).toEqual([{ op: 'audit', args: expect.objectContaining({ actorId: 'sa-1', action: 'club.created' }) }])
  })

  it.each([['a Champion', CHAMPION], ['a Gatekeeper', GATEKEEPER]])('refuses %s editing a club, before any database call', async (_label, who) => {
    h.caller = who
    expect(await updateClubAction(null, form(edit))).toEqual({ error: 'Only Super Admins can edit clubs.' })
    expect(h.calls).toEqual([])
  })

  it('no longer says "saved" or writes an audit entry when nothing was changed', async () => {
    h.caller = SUPER_ADMIN
    h.rows = { clubs: [] } // the database changed no row (club missing, or not allowed)
    expect(await updateClubAction(null, form(edit))).toEqual({ error: 'Club not found.' })
    expect(audits()).toEqual([])
  })

  it('lets a Super Admin edit a club and audits it as them', async () => {
    h.caller = SUPER_ADMIN
    h.rows = { clubs: [{ id: CLUB_A }] }
    expect(await updateClubAction(null, form(edit))).toEqual({ success: true })
    expect(audits()).toEqual([{ op: 'audit', args: expect.objectContaining({ actorId: 'sa-1', action: 'club.updated', entityId: CLUB_A }) }])
  })
})

describe('Dashboards: each only for its own role', () => {
  it.each([['a Champion', CHAMPION], ['a Gatekeeper', GATEKEEPER], ['a signed-out caller', null]])(
    'gives %s nothing from the Super Admin dashboard, without reading anything', async (_label, who) => {
      h.caller = who
      expect(await getDashboardData()).toMatchObject({ activeGatekeepersPerClub: [], totalActiveChampions: 0, upcomingEvents: { total: 0, events: [] } })
      expect(await getOnboardingProgress('this_month')).toEqual({ items: [], momChangePct: null })
      expect(await getUpcomingEvents('next_7_days')).toEqual({ total: 0, events: [] })
      expect(h.calls).toEqual([])
      expect(h.unguardedClient).toBe(0)
    })

  it('lets a Super Admin read the dashboard figures', async () => {
    h.caller = SUPER_ADMIN
    h.rows = { clubs: [{ id: CLUB_A, name: 'ZZ Club' }] }
    await getUpcomingEvents('next_7_days')
    expect(h.calls).toContainEqual({ table: 'clubs', op: 'read' })
  })

  it.each([['a Super Admin', SUPER_ADMIN], ['a Gatekeeper', GATEKEEPER], ['a signed-out caller', null]])(
    'gives %s nothing from the Champion dashboard, and never uses the service-role key', async (_label, who) => {
      h.caller = who
      expect(await getChampionDashboardData()).toMatchObject({ clubId: '', clubName: '' })
      expect(h.calls).toEqual([])
      expect(h.unguardedClient).toBe(0)
    })

  it('shows a Champion their own club, taken from their account', async () => {
    h.caller = CHAMPION
    h.rows = { clubs: [{ id: CLUB_A, name: 'ZZ Club' }] }
    expect(await getChampionDashboardData()).toMatchObject({ clubId: CLUB_A, clubName: 'ZZ Club' })
  })
})

describe('Certificates: remove, undo remove, add to several people', () => {
  const removal = { certificate_id: CERT_ID, category: 'Added by mistake', reason: 'Added to the wrong record by mistake.' }

  it('refuses a deactivated or signed-out caller before asking the database', async () => {
    expect(await removeCertificateAction(null, form(removal))).toEqual({ error: expect.stringContaining('deactivated') })
    expect(await restoreCertificateAction(null, form({ certificate_id: CERT_ID }))).toEqual({ error: expect.stringContaining('deactivated') })
    expect(h.calls).toEqual([])
    expect(h.unguardedClient).toBe(0)
  })

  it('passes an active caller to the database, which still checks permission and scope', async () => {
    h.caller = CHAMPION
    expect(await removeCertificateAction(null, form(removal))).toMatchObject({ success: true })
    expect(await restoreCertificateAction(null, form({ certificate_id: CERT_ID }))).toMatchObject({ success: true })
    expect(h.calls.map(c => c.rpc)).toEqual(['remove_certificate', 'restore_certificate'])
  })

  it('adding to several people skips anyone outside the caller’s scope', async () => {
    h.caller = CHAMPION
    h.rows = {
      certification_type_statuses: [{ id: TYPE_ID, name: 'ZZ Course', status: 'active', offered_from: '2020-01-01', offered_until: null }],
      profiles: [{ id: PERSON_1, full_name: 'ZZ In Club' }, { id: PERSON_2, full_name: 'ZZ Other Club' }],
      certificate_statuses: [],
    }
    h.rpcResult = { cert_can: () => true, cert_in_scope: args => args.p_holder === PERSON_1 }
    const state = await addCertificateToManyAction(null, form({
      holder_ids: [PERSON_1, PERSON_2], type_id: TYPE_ID, achieved_on: '2024-05-01', format: 'physical',
    }))
    expect(state).toEqual({ done: [
      { name: 'ZZ In Club', ok: true, note: undefined },
      { name: 'ZZ Other Club', ok: false, note: 'You can’t add certificates for this person.' },
    ] })
    const inserts = h.calls.filter(c => c.table === 'certificates' && c.op === 'insert')
    expect(inserts).toEqual([expect.objectContaining({ args: expect.objectContaining({ holder_id: PERSON_1 }) })])
  })

  it('adding to several people refuses a signed-out caller before reading anything', async () => {
    const state = await addCertificateToManyAction(null, form({ holder_ids: [PERSON_1], type_id: TYPE_ID, achieved_on: '2024-05-01' }))
    expect(state).toEqual({ error: expect.stringContaining('deactivated') })
    expect(h.calls).toEqual([])
  })
})

describe('Self-reported certifications: withdraw, verify, remove', () => {
  const selfRemoval = { self_id: CERT_ID, category: 'Not a recognised certification', reason: 'This is not a recognised course.' }

  it('refuses a deactivated or signed-out caller before asking the database', async () => {
    for (const result of [
      await withdrawSelfReportedAction(null, form({ self_id: CERT_ID })),
      await verifySelfReportedAction(null, form({ self_id: CERT_ID })),
      await removeSelfReportedAction(null, form(selfRemoval)),
    ]) expect(result).toEqual({ error: expect.stringContaining('deactivated') })
    expect(writes()).toEqual([])
    expect(h.unguardedClient).toBe(0)
  })

  it('passes an active caller to the database, which still checks who may review', async () => {
    h.caller = CHAMPION
    h.rows = { self_reported_certificates: [{ id: CERT_ID }] }
    expect(await withdrawSelfReportedAction(null, form({ self_id: CERT_ID }))).toMatchObject({ success: true })
    expect(await verifySelfReportedAction(null, form({ self_id: CERT_ID }))).toMatchObject({ success: true })
    expect(await removeSelfReportedAction(null, form(selfRemoval))).toMatchObject({ success: true })
    expect(h.calls.filter(c => c.rpc).map(c => c.args)).toEqual([
      expect.objectContaining({ p_verify: true }), expect.objectContaining({ p_verify: false }),
    ])
  })
})
