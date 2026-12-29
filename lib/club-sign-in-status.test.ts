import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// HMM-633: the Champion dashboard's "Not logged in" card reads the whole
// club's sign-in status in one database call (club_sign_in_status()), not one
// service-role lookup per Gatekeeper, and a failed read is shown as an error.

const SQL = readFileSync('supabase/migrations/20261230000020_club_sign_in_status.sql', 'utf8')
const code = SQL.split('\n').filter(l => !l.trimStart().startsWith('--')).join('\n')

describe('club_sign_in_status migration', () => {
  it('is a SECURITY DEFINER function with a fixed search_path, for one club', () => {
    expect(code).toMatch(/CREATE OR REPLACE FUNCTION public\.club_sign_in_status\(p_club_id uuid\)/)
    expect(code).toMatch(/SECURITY DEFINER\s+SET search_path = public/)
    expect(code).toMatch(/STABLE/)
  })

  it('returns each active Gatekeeper of the club (no Champions) with their last sign-in', () => {
    expect(code).toMatch(/RETURNS TABLE \(member_id uuid, member_role public\.user_role, last_sign_in_at timestamptz, has_signed_in boolean\)/)
    expect(code).toMatch(/LEFT JOIN auth\.users u ON u\.id = p\.id/)
    expect(code).toMatch(/u\.last_sign_in_at IS NOT NULL/)
    expect(code).toMatch(/p\.club_id = p_club_id/)
    expect(code).toMatch(/AND p\.is_active/)
    expect(code).toMatch(/AND p\.role = 'gatekeeper';/)
    expect(code).not.toMatch(/'champion', 'gatekeeper'|p\.role IN/)
  })

  it('only for a Super Admin or a Champion of that club; anyone else gets an error, not an empty list', () => {
    expect(code).toMatch(/public\.current_user_role\(\) = 'super_admin'/)
    expect(code).toMatch(/public\.current_user_role\(\) = 'champion' AND public\.current_user_club_id\(\) = p_club_id/)
    expect(code).toMatch(/RAISE EXCEPTION .* USING ERRCODE = '42501'/)
  })

  it('callable by signed-in users only', () => {
    expect(code).toMatch(/REVOKE ALL ON FUNCTION public\.club_sign_in_status\(uuid\) FROM PUBLIC, anon;/)
    expect(code).toMatch(/GRANT EXECUTE ON FUNCTION public\.club_sign_in_status\(uuid\) TO authenticated;/)
  })

  it('is additive: changes no table, data or other function', () => {
    expect(code).not.toMatch(/^\s*(UPDATE|DELETE|INSERT|ALTER|DROP|TRUNCATE)\b/im)
    expect(code.match(/CREATE OR REPLACE FUNCTION/g)).toHaveLength(1)
  })
})

const s = vi.hoisted(() => ({
  calls: [] as string[],
  rpcFails: false,
  admin: 0,
  gatekeepers: [] as { id: string; full_name: string; email: string; created_at: string }[],
  signIns: [] as { member_id: string; member_role: string; last_sign_in_at: string | null; has_signed_in: boolean }[],
}))

function fakeClient() {
  const builder = (result: () => { data: unknown; count?: number | null; error: unknown }) => {
    let from = 0, to = Infinity
    const b: Record<string, unknown> = {}
    for (const op of ['select', 'eq', 'neq', 'in', 'is', 'order', 'gt', 'gte', 'lt', 'lte']) b[op] = () => b
    b.range = (a: number, z: number) => { from = a; to = z; return b }
    b.single = async () => ({ data: { id: 'club-1', name: 'ZZ Club' }, error: null })
    b.then = (ok: (v: unknown) => unknown) => {
      const r = result()
      return Promise.resolve(Array.isArray(r.data) ? { ...r, data: r.data.slice(from, to + 1) } : r).then(ok)
    }
    return b
  }
  return {
    from: (table: string) => { s.calls.push(table); return builder(() => table === 'profiles' ? { data: s.gatekeepers, count: s.gatekeepers.length, error: null } : { data: [], error: null }) },
    rpc: (name: string, args: unknown) => {
      s.calls.push(`rpc:${name}:${JSON.stringify(args)}`)
      return builder(() => s.rpcFails ? { data: null, error: { message: 'permission denied' } } : { data: s.signIns, error: null })
    },
  }
}

vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/guards.server', () => ({
  requireRole: vi.fn(async () => ({ ok: true, caller: { id: 'me', role: 'champion', clubId: 'club-1', supabase: fakeClient() } })),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { s.admin++; return {} } }))
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => h('a', { href }, children) }))

import { notLoggedIn } from '@/lib/champion/dashboard'
import { getChampionDashboardData } from '@/actions/champion-dashboard'
import { OnboardingStatusWidget } from '@/components/champion-dashboard/onboarding-status-widget'

const gk = (id: string) => ({ id, full_name: `ZZ ${id}`, email: `${id}@example.com`, created_at: '2026-12-01T00:00:00Z' })
const status = (id: string, signedIn: boolean) => ({ member_id: id, member_role: 'gatekeeper', last_sign_in_at: signedIn ? '2026-12-20T10:00:00Z' : null, has_signed_in: signedIn })

beforeEach(() => {
  s.calls = []
  s.rpcFails = false
  s.admin = 0
  s.gatekeepers = [gk('g1'), gk('g2'), gk('g3')]
  s.signIns = [status('g1', true), status('g2', false)]
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('who has not logged in', () => {
  it('keeps the Gatekeepers not shown as signed in, in their order', () => {
    expect(notLoggedIn([gk('g3'), gk('g1'), gk('g2')], [status('g1', true), status('g2', false)]).map(g => g.id)).toEqual(['g3', 'g2'])
  })

  it('nobody when everyone has signed in', () => {
    expect(notLoggedIn([gk('g1')], [status('g1', true)])).toEqual([])
  })
})

describe('Champion dashboard: Not logged in', () => {
  it('reads the club’s sign-in status in one call, with the Champion’s session, never the service-role key', async () => {
    const d = await getChampionDashboardData()
    expect(d.notYetLoggedIn?.map(g => g.id)).toEqual(['g2', 'g3'])
    expect(s.calls.filter(c => c.startsWith('rpc:'))).toEqual(['rpc:club_sign_in_status:{"p_club_id":"club-1"}'])
    expect(s.admin).toBe(0)
  })

  it('no call when the club has no active Gatekeepers', async () => {
    s.gatekeepers = []
    expect((await getChampionDashboardData()).notYetLoggedIn).toEqual([])
    expect(s.calls.some(c => c.startsWith('rpc:'))).toBe(false)
  })

  it('a failed read is null, not everyone (or no one) "not logged in"', async () => {
    s.rpcFails = true
    const d = await getChampionDashboardData()
    expect(d.notYetLoggedIn).toBeNull()
    expect(d.clubName).toBe('ZZ Club')
  })

  it('the card shows the error instead of a list or "everyone has logged in"', () => {
    const html = renderToStaticMarkup(h(OnboardingStatusWidget, { data: null }))
    expect(html).toContain('Couldn’t load this. Please refresh.')
    expect(html).not.toContain('has logged in')
    expect(html).not.toContain('Not logged in<')
  })
})
