import { describe, expect, it, vi } from 'vitest'

// HMM-632: Supabase sends at most 1,000 rows per request. Figures on the
// dashboards, certificates and events are counted by the database, or read
// in batches, so they stay right past 1,000 rows.

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))

import { loadEventCounts } from '@/lib/event-counts.server'
import { holderCounts, typeImpact, typeIssuedFacts } from '@/lib/certifications.server'
import { loadDashboardKpis } from '@/lib/dashboard-kpis.server'

type Call = [string, ...unknown[]]
type Query = { table: string; calls: Call[] }

/**
 * A fake client like the real one: a plain read returns at most 1,000 rows
 * (of the `rows` for its table, within `.range()`); a head count returns
 * `count(query)`.
 */
function fakeDb(rows: Record<string, object[]>, count: (q: Query) => number = () => 0) {
  const queries: Query[] = []
  const client = {
    from(table: string) {
      const q: Query = { table, calls: [] }
      queries.push(q)
      let head = false
      let window: [number, number] = [0, 999]
      const b: Record<string, unknown> = {}
      for (const m of ['eq', 'neq', 'in', 'is', 'gte', 'lt', 'gt', 'lte', 'or', 'order']) b[m] = (...a: unknown[]) => { q.calls.push([m, ...a]); return b }
      b.select = (cols: string, opts?: { head?: boolean }) => { q.calls.push(['select', cols, opts]); head = !!opts?.head; return b }
      b.range = (from: number, to: number) => { q.calls.push(['range', from, to]); window = [from, to]; return b }
      b.then = (ok: (r: unknown) => unknown) => {
        if (head) return Promise.resolve({ data: null, count: count(q), error: null }).then(ok)
        const all = rows[table] ?? []
        const page = all.slice(window[0], Math.min(window[1] + 1, window[0] + 1000))
        return Promise.resolve({ data: page, error: null }).then(ok)
      }
      return b
    },
  }
  return { client: client as never, queries }
}
const eqOf = (q: Query, col: string) => q.calls.find(c => c[0] === 'eq' && c[1] === col)?.[2]

describe('Events page figures', () => {
  it('counted by the database: all events, each type and the next 30 days', async () => {
    const perType: Record<string, number> = { qpr_session: 1200, awareness_program: 300, workshop: 5, other: 0 }
    const { client, queries } = fakeDb({}, q => {
      const type = eqOf(q, 'type') as string | undefined
      if (type) return perType[type]
      return q.calls.some(c => c[0] === 'gte') ? 1100 : 1505
    })
    const counts = await loadEventCounts(client, { from: 'a', to: 'b' })
    expect(counts).toEqual({ typeCounts: perType, total: 1505, inWindow: 1100 })
    expect(queries.every(q => q.calls.some(c => c[0] === 'select' && (c[2] as { head?: boolean })?.head))).toBe(true)
    expect(queries.every(q => eqOf(q, 'is_cancelled') === false)).toBe(true)
  })
})

describe('Certification type figures', () => {
  it('holders per type are counted by the database', async () => {
    const { client } = fakeDb({ certification_type_statuses: [{ id: 't1' }, { id: 't2' }, { id: 't3' }] }, q => ({ t1: 2500, t2: 3, t3: 0 })[eqOf(q, 'type_id') as string] ?? 0)
    expect(await holderCounts(client)).toEqual({ t1: 2500, t2: 3 })
  })

  it('the retire / reactivate figures include every certificate past 1,000', async () => {
    const rows = [
      ...Array.from({ length: 1500 }, () => ({ status: 'valid', stopped_on: null })),
      ...Array.from({ length: 700 }, () => ({ status: 'stopped', stopped_on: '2026-01-01' })),
    ]
    const { client } = fakeDb({ certificate_statuses: rows })
    const impact = await typeImpact(client, 't1')
    expect(impact.holders).toBe(2200)
    expect(impact.validNow).toBe(1500)
    expect(impact.stopped).toBe(700)
    expect(impact.byStatus).toEqual({ valid: 1500, expiringSoon: 0, expired: 0, stopped: 700 })
  })

  it('the issued facts (which lock a type’s rules) include every certificate past 1,000', async () => {
    const rows = Array.from({ length: 1800 }, (_, i) => ({ holder_id: `p${i % 1200}`, achieved_on: i === 1700 ? '2026-12-01' : '2026-01-01' }))
    const { client } = fakeDb({ certificates: rows })
    expect(await typeIssuedFacts(client, 't1')).toEqual({ certificates: 1800, people: 1200, latestAchievedOn: '2026-12-01' })
  })
})

describe('Super Admin dashboard figures', () => {
  it('Gatekeepers and Champions past 1,000 are all counted', async () => {
    const { client } = fakeDb({
      clubs: [{ id: 'c1', is_active: true }],
      profiles: Array.from({ length: 1300 }, (_, i) => ({ id: `g${i}`, created_at: '2026-01-01T00:00:00Z' })),
      certificate_statuses: [],
      certification_type_statuses: [],
    })
    const kpis = await loadDashboardKpis(client)
    expect(kpis.gatekeepers.total).toBe(1300)
    expect(kpis.champions.active).toBe(1300)
  })
})
