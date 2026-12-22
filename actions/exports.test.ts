import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toCsv } from '@/lib/csv'

// HMM-164: the Super Admin list downloads. A small in-memory stand-in for the
// Supabase client applies the filters the export asks for, and pages its
// answers the way the real server does (at most `cap` rows per request), so
// these tests show the download holds every matching row, not one page.
// All names, emails and numbers below are made up.

type Row = Record<string, unknown>
type Role = 'super_admin' | 'champion' | 'gatekeeper'

const h = vi.hoisted(() => ({
  caller: null as null | { id: string; role: Role },
  tables: {} as Record<string, Row[]>,
  certs: [] as Row[],
  types: [] as { id: string; name: string; code: string; status: string }[],
  figures: [] as Row[],
  audit: [] as Record<string, unknown>[],
  reads: [] as { table: string; filters: string[] }[],
  cap: 1000,
  failTable: null as string | null,
  // The redesigned Clubs and Champions lists' rows, as their loaders return them.
  clubRows: [] as Row[],
  championRows: [] as Row[],
  listLoadFails: false,
}))

function unquoteLike(pattern: string): string {
  // `"%text%"` → text, undoing the quoting and LIKE escapes of lib/search-filter.ts.
  return pattern.slice(2, -2).replace(/\\(.)/g, '$1').toLowerCase()
}

function fakeClient() {
  return {
    from(table: string) {
      const preds: ((r: Row) => boolean)[] = []
      const log: string[] = []
      let range: [number, number] | null = null
      let head = false
      const b: Record<string, unknown> = {}
      b.select = (_cols: string, opts?: { head?: boolean }) => { head = !!opts?.head; return b }
      b.eq = (c: string, v: unknown) => { log.push(`eq:${c}=${v}`); preds.push(r => r[c] === v); return b }
      b.in = (c: string, vs: unknown[]) => { log.push(`in:${c}`); preds.push(r => vs.includes(r[c])); return b }
      b.is = () => b
      b.ilike = (c: string, p: string) => {
        log.push(`ilike:${c}=${p}`)
        const text = p.replace(/%/g, '').toLowerCase()
        preds.push(r => String(r[c] ?? '').toLowerCase().includes(text))
        return b
      }
      b.or = (expr: string) => {
        log.push(`or:${expr}`)
        const parts = expr.split(/,(?=[a-z_]+\.ilike\.)/).map(p => {
          const [col, , ...rest] = p.split('.')
          return { col, text: unquoteLike(rest.join('.')) }
        })
        preds.push(r => parts.some(({ col, text }) => String(r[col] ?? '').toLowerCase().includes(text)))
        return b
      }
      b.order = () => b
      b.range = (from: number, to: number) => { range = [from, to]; return b }
      b.then = (resolve: (v: unknown) => unknown) => {
        h.reads.push({ table, filters: log })
        if (h.failTable === table) return resolve({ data: null, error: { message: 'boom' }, count: null })
        const all = (h.tables[table] ?? []).filter(r => preds.every(p => p(r)))
        if (head) return resolve({ data: null, error: null, count: all.length })
        const [from, to] = range ?? [0, all.length - 1]
        return resolve({ data: all.slice(from, Math.min(to + 1, from + h.cap)), error: null })
      }
      return b
    },
    rpc: async (name: string, args: { p_club_ids: string[] }) =>
      name === 'club_list_figures'
        ? { data: h.figures.filter(f => args.p_club_ids.includes(f.club_id as string)), error: null }
        : { data: null, error: { message: 'unknown rpc' } },
  }
}

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient() }))
vi.mock('@/lib/auth/guards.server', () => ({
  requireRole: vi.fn(async (roles: Role[], message?: string) => {
    if (!h.caller) return { ok: false, reason: 'unauthenticated', message: 'Please sign in again.' }
    if (!roles.includes(h.caller.role)) return { ok: false, reason: 'forbidden', message: message ?? 'You don’t have permission to do this.' }
    return { ok: true, caller: { ...h.caller, clubId: null, supabase: fakeClient() } }
  }),
}))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn(async (entry: Record<string, unknown>) => { h.audit.push(entry) }) }))
vi.mock('@/lib/cert-summary.server', async () => {
  const { byHolder } = await import('@/lib/cert-summary')
  return {
    loadCertSummary: vi.fn(async (_s: unknown, ids?: string[]) => ({
      byHolder: byHolder((h.certs as never[]).filter((c: { holder_id: string }) => !ids || ids.includes(c.holder_id))),
      types: h.types,
    })),
  }
})
// Clubs and Champions: the export uses the very loaders the redesigned pages
// use (lib/club-list.server.ts, lib/champion-list.server.ts), then the pages'
// own filter and sort rules, which run for real here.
vi.mock('@/lib/club-figures', () => ({ loadClubFigures: vi.fn(async () => new Map()) }))
vi.mock('@/lib/club-list.server', () => ({
  loadClubs: vi.fn(async () => { if (h.listLoadFails) throw new Error('read failed'); return h.clubRows }),
  loadClubListRows: vi.fn(async (_s: unknown, clubs: Row[]) => clubs),
}))
vi.mock('@/lib/champion-list.server', () => ({
  loadChampions: vi.fn(async () => { if (h.listLoadFails) throw new Error('read failed'); return { champions: h.championRows } }),
  championClubIds: vi.fn(() => []),
  loadChampionListRows: vi.fn(async (_s: unknown, base: { champions: Row[] }) => ({ rows: base.champions })),
}))
vi.mock('@/lib/org-date', async (orig) => ({ ...(await orig<object>()), todayDateString: () => '2026-12-08' }))

import { exportListCsvAction } from '@/actions/exports'

const CLUB_A = '11111111-1111-1111-1111-111111111111'
const CLUB_B = '22222222-2222-2222-2222-222222222222'

function gatekeeper(i: number, extra: Row = {}): Row {
  return {
    id: `gk-${String(i).padStart(5, '0')}`, role: 'gatekeeper', full_name: `Test Person ${i}`, email: `person${i}@example.test`,
    phone: null, gatekeeper_code: `GK-${i}`, is_active: true, club_id: CLUB_A, ...extra,
  }
}

function club(extra: Row): Row {
  return {
    club_code: null, location: 'Colombo', district: null, is_active: true, created_at: '2026-01-01', champions: [], gatekeepers: 0,
    certified: 0, people: 0, allGatekeepers: 0, expiringSoon: 0, upcomingEvents: 0, contact_email: null, contact_phone: null, ...extra,
  }
}

function champion(extra: Row): Row {
  return {
    phone: null, title: null, is_active: true, deactivation_reason: null, created_at: '2026-01-01', club: null, gatekeepers: 0, certs: [],
    clubGatekeepers: 0, clubCertified: 0, clubPeople: 0, ...extra,
  }
}

beforeEach(() => {
  h.caller = { id: 'admin-1', role: 'super_admin' }
  h.audit = []
  h.reads = []
  h.cap = 1000
  h.failTable = null
  h.listLoadFails = false
  h.clubRows = [
    club({ id: CLUB_A, name: 'Zeta Test Club', club_code: 'ZTC', location: 'Kandy', district: 'Central', created_at: '2026-02-01', champions: ['Champion One'], gatekeepers: 3, people: 4, certified: 2 }),
    club({ id: CLUB_B, name: 'Omega Test Club', club_code: 'OTC', location: 'Galle', district: null, is_active: false, created_at: '2026-01-01' }),
  ]
  h.championRows = [
    champion({ id: 'ch-1', full_name: 'Champion One', email: 'ch1@example.test', created_at: '2026-02-01', club: { id: CLUB_A, name: 'Zeta Test Club', district: 'Central', is_active: true }, gatekeepers: 3 }),
    champion({ id: 'ch-2', full_name: 'Champion Two', email: 'ch2@example.test', title: 'Dr', is_active: false, created_at: '2026-01-01', club: { id: CLUB_B, name: 'Omega Test Club', district: null, is_active: false } }),
  ]
  h.certs = []
  h.types = [{ id: 'type-fa', name: 'First Aid', code: 'FA', status: 'active' }]
  h.figures = [{ club_id: CLUB_A, gatekeepers: 3, people: 4, certified: 2 }]
  h.tables = {
    clubs: [
      { id: CLUB_A, name: 'Zeta Test Club', club_code: 'ZTC', location: 'Kandy', is_active: true },
      { id: CLUB_B, name: 'Omega Test Club', club_code: 'OTC', location: 'Galle', is_active: false },
    ],
    profiles: [
      { id: 'ch-1', role: 'champion', full_name: 'Champion One', email: 'ch1@example.test', phone: null, title: null, is_active: true, club_id: CLUB_A, clubs: { name: 'Zeta Test Club' } },
      { id: 'ch-2', role: 'champion', full_name: 'Champion Two', email: 'ch2@example.test', phone: null, title: 'Dr', is_active: false, club_id: CLUB_B, clubs: { name: 'Omega Test Club' } },
    ],
  }
})

describe('who may download', () => {
  it.each<[string, null | { id: string; role: Role }]>([
    ['a Champion', { id: 'ch-1', role: 'champion' }],
    ['a Gatekeeper', { id: 'gk-1', role: 'gatekeeper' }],
    ['someone signed out or deactivated', null],
  ])('refuses %s before reading any row, and records nothing', async (_who, caller) => {
    h.caller = caller
    for (const list of ['clubs', 'champions', 'gatekeepers'] as const) {
      const result = await exportListCsvAction(list, {})
      expect(result.ok).toBe(false)
    }
    expect(h.reads).toEqual([])
    expect(h.audit).toEqual([])
  })

  it('tells a non-Super Admin why', async () => {
    h.caller = { id: 'ch-1', role: 'champion' }
    expect(await exportListCsvAction('gatekeepers', {})).toEqual({ ok: false, error: 'Only Super Admins can download these lists.' })
  })

  it('refuses a list that does not exist', async () => {
    const result = await exportListCsvAction('profiles' as never, {})
    expect(result.ok).toBe(false)
    expect(h.reads).toEqual([])
  })
})

describe('Gatekeepers download (Sc02)', () => {
  it('has every matching row, past the 1,000-row page the server sends (Sc01)', async () => {
    h.tables.profiles.push(...Array.from({ length: 2345 }, (_, i) => gatekeeper(i)))
    const result = await exportListCsvAction('gatekeepers', {})
    if (!result.ok) throw new Error(result.error)
    expect(result.rowCount).toBe(2345)
    expect(result.rows).toHaveLength(2346)
    expect(result.fileName).toBe('gatekeepers-export-2026-12-08.csv')
  })

  it('still has every row when the server sends fewer per request', async () => {
    h.cap = 7
    h.tables.profiles.push(...Array.from({ length: 30 }, (_, i) => gatekeeper(i)))
    const result = await exportListCsvAction('gatekeepers', {})
    expect(result.ok && result.rowCount).toBe(30)
  })

  it('has the columns the list shows, plus each person’s certifications', async () => {
    h.tables.profiles.push(gatekeeper(1, { phone: '+94770000001' }))
    h.certs = [{ id: 'c1', holder_id: 'gk-00001', type_id: 'type-fa', status: 'expiring_soon', achieved_on: '2025-01-10', expires_on: '2027-01-02' }]
    const result = await exportListCsvAction('gatekeepers', {})
    if (!result.ok) throw new Error(result.error)
    expect(result.rows[0]).toEqual(['Full Name', 'Email', 'Phone', 'Gatekeeper ID', 'Assigned Club', 'Club Code', 'Assigned Champion', 'Account Status', 'Certification Status', 'Certifications'])
    expect(result.rows[1]).toEqual(['Test Person 1', 'person1@example.test', '+94770000001', 'GK-1', 'Zeta Test Club', 'ZTC', 'Champion One', 'Active', 'Expiring soon', 'First Aid (Expiring soon; Until 2 Jan 2027)'])
  })

  it('applies the search as plain text (HMM-463)', async () => {
    h.tables.profiles.push(gatekeeper(1, { full_name: 'Amaya, Perera' }), gatekeeper(2, { full_name: 'Nimal Silva' }))
    const result = await exportListCsvAction('gatekeepers', { q: 'amaya, p' })
    if (!result.ok) throw new Error(result.error)
    expect(result.rows.slice(1).map(r => r[0])).toEqual(['Amaya, Perera'])
    const read = h.reads.find(r => r.filters.some(f => f.startsWith('or:')))
    expect(read?.filters).toContain('or:full_name.ilike."%amaya, p%",email.ilike."%amaya, p%",phone.ilike."%amaya, p%",gatekeeper_code.ilike."%amaya, p%"')
  })

  it('applies the club filter', async () => {
    h.tables.profiles.push(gatekeeper(1), gatekeeper(2, { club_id: CLUB_B }))
    const result = await exportListCsvAction('gatekeepers', { club: CLUB_B })
    expect(result.ok && result.rows.slice(1).map(r => r[0])).toEqual(['Test Person 2'])
  })

  it('applies the Champion filter through the Champion’s club, and matches nobody for an inactive Champion', async () => {
    h.tables.profiles.push(gatekeeper(1), gatekeeper(2, { club_id: CLUB_B }))
    const active = await exportListCsvAction('gatekeepers', { champion: 'ch-1' })
    expect(active.ok && active.rows.slice(1).map(r => r[0])).toEqual(['Test Person 1'])
    const inactive = await exportListCsvAction('gatekeepers', { champion: 'ch-2' })
    expect(inactive.ok && inactive.rowCount).toBe(0)
  })

  it('applies the status and certification filters', async () => {
    h.tables.profiles.push(gatekeeper(1), gatekeeper(2), gatekeeper(3, { is_active: false }))
    h.certs = [{ id: 'c1', holder_id: 'gk-00001', type_id: 'type-fa', status: 'valid', achieved_on: '2026-01-01', expires_on: '2028-01-01' }]
    const certified = await exportListCsvAction('gatekeepers', { status: 'certified' })
    expect(certified.ok && certified.rows.slice(1).map(r => r[0])).toEqual(['Test Person 1'])
    const none = await exportListCsvAction('gatekeepers', { cert: 'none' })
    expect(none.ok && none.rows.slice(1).map(r => r[0])).toEqual(['Test Person 2', 'Test Person 3'])
    const inactive = await exportListCsvAction('gatekeepers', { status: 'inactive' })
    expect(inactive.ok && inactive.rows.slice(1).map(r => r[0])).toEqual(['Test Person 3'])
  })

  it('ignores filters the list does not have, and anything that is not text', async () => {
    h.tables.profiles.push(gatekeeper(1), gatekeeper(2, { club_id: CLUB_B }))
    const result = await exportListCsvAction('gatekeepers', { role: 'champion', club: 42, q: { or: 'x' } })
    expect(result.ok && result.rowCount).toBe(2)
    expect(h.audit[0].details).toMatchObject({ filters: {} })
  })

  it('writes formula-safe cells: = + - @ open as text (Sc04)', async () => {
    h.tables.profiles.push(gatekeeper(1, { full_name: '=HYPERLINK("http://evil.example")', phone: '+94770000001', gatekeeper_code: '@GK', email: '-x@example.test' }))
    const result = await exportListCsvAction('gatekeepers', {})
    if (!result.ok) throw new Error(result.error)
    const line = toCsv(result.rows).split('\r\n')[1]
    expect(line.startsWith(`"'=HYPERLINK(""http://evil.example"")",'-x@example.test,'+94770000001,'@GK,`)).toBe(true)
  })

  it('reports a failed read as an error, not a short file, and records nothing', async () => {
    h.failTable = 'profiles'
    const result = await exportListCsvAction('gatekeepers', {})
    expect(result).toEqual({ ok: false, error: 'The download could not be prepared. Please try again.' })
    expect(h.audit).toEqual([])
  })
})

describe('audit history (Sc03)', () => {
  it('records who downloaded which list, the filters and the row count, without the rows', async () => {
    h.tables.profiles.push(gatekeeper(1), gatekeeper(2))
    await exportListCsvAction('gatekeepers', { club: CLUB_A, q: ' test ' })
    expect(h.audit).toEqual([{
      actorId: 'admin-1',
      action: 'gatekeepers.exported',
      entityType: 'gatekeeper',
      details: { list: 'gatekeepers', filters: { club: CLUB_A, q: 'test' }, row_count: 2, format: 'csv' },
    }])
    expect(JSON.stringify(h.audit)).not.toContain('example.test')
  })

  it('records Clubs and Champions downloads too', async () => {
    await exportListCsvAction('clubs', {})
    await exportListCsvAction('champions', { status: 'active' })
    expect(h.audit.map(a => a.action)).toEqual(['clubs.exported', 'champions.exported'])
  })
})

describe('Clubs download: the redesigned list, every page (Sc01)', () => {
  const HEADER = ['Club Name', 'Club Code', 'Location', 'District', 'Status', 'Gatekeepers', 'Assigned Champions', 'Certification Readiness (%)']

  it('has every matching club, not only the 10 on screen', async () => {
    h.clubRows.push(...Array.from({ length: 1205 }, (_, i) => club({ id: `club-${String(i).padStart(4, '0')}`, name: `Test Club ${i}` })))
    const all = await exportListCsvAction('clubs', {})
    expect(all.ok && all.rowCount).toBe(1207)
  })

  it('has the list’s columns, with District, and calls an inactive club Paused', async () => {
    const paused = await exportListCsvAction('clubs', { status: 'paused' })
    expect(paused.ok && paused.rows).toEqual([HEADER, ['Omega Test Club', 'OTC', 'Galle', '', 'Paused', 0, '', '']])
    const zeta = await exportListCsvAction('clubs', { q: 'zeta' })
    expect(zeta.ok && zeta.rows[1]).toEqual(['Zeta Test Club', 'ZTC', 'Kandy', 'Central', 'Active', 3, 'Champion One', 50])
  })

  it('reads an old status=inactive link as Paused, like the page', async () => {
    const result = await exportListCsvAction('clubs', { status: 'inactive' })
    expect(result.ok && result.rows.slice(1).map(r => r[0])).toEqual(['Omega Test Club'])
  })

  it('applies the district filter, including No district', async () => {
    const central = await exportListCsvAction('clubs', { district: 'Central' })
    expect(central.ok && central.rows.slice(1).map(r => r[0])).toEqual(['Zeta Test Club'])
    const none = await exportListCsvAction('clubs', { district: 'none' })
    expect(none.ok && none.rows.slice(1).map(r => r[0])).toEqual(['Omega Test Club'])
  })

  it('searches district and location too, as the page does', async () => {
    const result = await exportListCsvAction('clubs', { q: 'galle' })
    expect(result.ok && result.rows.slice(1).map(r => r[0])).toEqual(['Omega Test Club'])
  })

  it('keeps the list’s order: newest first by default, or the chosen sort', async () => {
    const newest = await exportListCsvAction('clubs', {})
    expect(newest.ok && newest.rows.slice(1).map(r => r[0])).toEqual(['Zeta Test Club', 'Omega Test Club'])
    const byName = await exportListCsvAction('clubs', { sort: 'name' })
    expect(byName.ok && byName.rows.slice(1).map(r => r[0])).toEqual(['Omega Test Club', 'Zeta Test Club'])
  })

  it('reports a failed read as an error, and records nothing', async () => {
    h.listLoadFails = true
    expect(await exportListCsvAction('clubs', {})).toEqual({ ok: false, error: 'The download could not be prepared. Please try again.' })
    expect(h.audit).toEqual([])
  })
})

describe('Champions download: the redesigned list, every page (Sc01)', () => {
  it('has every matching Champion, not only the 10 on screen', async () => {
    h.championRows.push(...Array.from({ length: 1100 }, (_, i) => champion({ id: `ch-x${i}`, full_name: `Test Champion ${i}`, email: `c${i}@example.test` })))
    const all = await exportListCsvAction('champions', {})
    expect(all.ok && all.rowCount).toBe(1102)
  })

  it('applies the club and status filters, with the list’s columns', async () => {
    const result = await exportListCsvAction('champions', { club: CLUB_B, status: 'inactive' })
    expect(result.ok && result.rows).toEqual([
      ['Full Name', 'Email', 'Phone', 'Title', 'Assigned Club', 'Gatekeepers in Club', 'Status'],
      ['Champion Two', 'ch2@example.test', '', 'Dr', 'Omega Test Club', 0, 'Inactive'],
    ])
  })

  it('applies the No club filter', async () => {
    h.championRows.push(champion({ id: 'ch-3', full_name: 'Champion Three', email: 'ch3@example.test' }))
    const result = await exportListCsvAction('champions', { club: 'none' })
    expect(result.ok && result.rows.slice(1)).toEqual([['Champion Three', 'ch3@example.test', '', '', '—', 0, 'Active']])
  })

  it('applies the search to name and email', async () => {
    const result = await exportListCsvAction('champions', { q: 'CH1@' })
    expect(result.ok && result.rows.slice(1).map(r => r[0])).toEqual(['Champion One'])
  })

  it('applies the certification filters', async () => {
    h.championRows[1].certs = [{ id: 'c1', holder_id: 'ch-2', type_id: 'type-fa', status: 'expired', achieved_on: '2020-01-01', expires_on: '2022-01-01' }]
    const expired = await exportListCsvAction('champions', { cert: 'type-fa', cstatus: 'expired' })
    expect(expired.ok && expired.rows.slice(1).map(r => r[0])).toEqual(['Champion Two'])
    const none = await exportListCsvAction('champions', { cert: 'none' })
    expect(none.ok && none.rows.slice(1).map(r => r[0])).toEqual(['Champion One'])
  })

  it('writes formula-safe cells: = + - @ open as text (Sc04)', async () => {
    h.championRows = [champion({ id: 'ch-9', full_name: '=HYPERLINK("x")', email: 'e@example.test', phone: '+94770000000', title: '@t' })]
    const result = await exportListCsvAction('champions', {})
    expect(result.ok && toCsv(result.rows).split('\r\n')[1]).toBe(`"'=HYPERLINK(""x"")",e@example.test,'+94770000000,'@t,—,0,Active`)
  })
})
