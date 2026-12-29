// @vitest-environment jsdom
// Champion Certifications, Types tab (Champion redesign 8): key figures and a
// Holders column from the same club figures as the Champion dashboard; view only.
import { readFileSync, readdirSync } from 'node:fs'
import { createElement as h } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CertificationTypeRow } from '@/lib/certification-types'
import { clubTypeFigures, typeCounts } from './types-figures'
import { ChampionCertKpis, ChampionCertTabBar, ChampionTypesList } from './types-parts'

// The dashboard's shared club figures (they read the whole club on the server).
const clubFigures = vi.hoisted(() => vi.fn())
vi.mock('@/components/certifications/certification-figures-card', () => ({ loadCertificationFigures: clubFigures }))
vi.mock('server-only', () => ({}))
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h('a', { href, ...rest }, children) }))

afterEach(cleanup)

const DIR = 'app/(dashboard)/champion/certifications'
const type = (id: string, over: Partial<CertificationTypeRow> = {}) => ({
  id, name: `Type ${id}`, code: id.toUpperCase(), status: 'active', validity_value: 2, validity_unit: 'years',
  offered_from: '2024-01-01', offered_until: null, retire_on: null, returns_on: null, created_from_existing: false, ...over,
}) as unknown as CertificationTypeRow

describe('figures (the dashboard’s club figures)', () => {
  it('holders per type, certified people and their share of everyone counted', () => {
    const f = clubTypeFigures({ people: ['me', 'c2', 'g1', 'g2', 'g3', 'g4'], perType: [{ typeId: 'a', holders: 3 }, { typeId: 'b', holders: 1 }], certified: 3 })
    expect(f).toEqual({ holders: { a: 3, b: 1 }, certified: 3, people: 6, pct: 50 })
  })

  it('0% for nobody', () => {
    expect(clubTypeFigures({ people: [], perType: [], certified: 0 })).toEqual({ holders: {}, certified: 0, people: 0, pct: 0 })
  })

  it('types in use and retired', () => {
    expect(typeCounts([{ status: 'active' }, { status: 'retiring' }, { status: 'retired' }])).toEqual({ inUse: 2, retired: 1 })
  })
})

// A stand-in for the Champion's Supabase session: answers each query from `rows`
// and records what was asked.
function fakeSupabase({ perms, rows }: { perms: Record<string, boolean>; rows: Record<string, unknown[]> }) {
  const asked: string[] = []
  const query = (table: string) => {
    let from = 0, to = Infinity, head = false
    const q = {
      select: (_c: string, o?: { head?: boolean }) => { head = !!o?.head; return q },
      in: () => q, eq: () => q, neq: () => q, is: () => q, order: () => q,
      range: (a: number, b: number) => { from = a; to = b; return q },
      single: () => Promise.resolve({ data: rows[table]?.[0] ?? null, error: null }),
      then: (ok: (r: unknown) => unknown) => {
        const all = rows[table] ?? []
        return Promise.resolve(head ? { count: all.length, error: null } : { data: all.slice(from, to + 1), error: null }).then(ok)
      },
    }
    return q
  }
  return {
    asked,
    client: {
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'me' } } }) },
      rpc: (_f: string, a: { p_permission: string }) => Promise.resolve({ data: perms[a.p_permission] ?? false }),
      from: (table: string) => { asked.push(table); return query(table) },
    },
  }
}

describe('loading', () => {
  const rows = {
    certification_type_statuses: [type('a')],
    profiles: [{ id: 'me', club_id: 'c1' }],
    self_reported_certificates: [{}, {}],
  }
  beforeEach(() => {
    clubFigures.mockReset()
    clubFigures.mockResolvedValue({ people: ['me', 'c2', 'g1'], perType: [{ typeId: 'a', holders: 2 }], certified: 2 })
  })

  it('reads types and the waiting count, and the holders from the dashboard’s figures for the Champion’s own club', async () => {
    const { loadChampionTypes } = await import('./types-data')
    const { client } = fakeSupabase({ perms: { 'certifications.types.view': true, 'certifications.journey.view': true, 'certifications.review.view': true }, rows })
    const r = await loadChampionTypes(client as never)
    expect(r.types?.map(t => t.id)).toEqual(['a'])
    expect(clubFigures).toHaveBeenCalledWith({ kind: 'club', clubId: 'c1' })
    expect(r.club).toEqual({ holders: { a: 2 }, certified: 2, people: 3, pct: 67 })
    expect(r.waiting).toBe(2)
  })

  it('without the journey permission: no holders or people figure, and no club figures loaded', async () => {
    const { loadChampionTypes } = await import('./types-data')
    const { client, asked } = fakeSupabase({ perms: { 'certifications.types.view': true }, rows })
    const r = await loadChampionTypes(client as never)
    expect(r.club).toBeNull()
    expect(r.waiting).toBeNull()
    expect(clubFigures).not.toHaveBeenCalled()
    expect(asked).not.toContain('certificate_statuses')
  })

  it('no figures when the shared loader refuses the club', async () => {
    clubFigures.mockResolvedValue(null)
    const { loadChampionTypes } = await import('./types-data')
    const { client } = fakeSupabase({ perms: { 'certifications.journey.view': true }, rows })
    expect((await loadChampionTypes(client as never)).club).toBeNull()
  })

  // HMM-631: a failed read is not shown as "No certification types yet".
  it('a failed read is reported, not shown as no types', async () => {
    clubFigures.mockRejectedValue(new Error('read failed'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { loadChampionTypes } = await import('./types-data')
    const { client } = fakeSupabase({ perms: { 'certifications.types.view': true, 'certifications.journey.view': true }, rows })
    const r = await loadChampionTypes(client as never)
    expect(r.failed).toBe(true)
    expect(r.club).toBeNull()
    render(h(ChampionTypesList, { types: r.types, holders: null, failed: r.failed }))
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load this.Please refresh.')
    expect(screen.queryByText('No certification types yet.')).toBeNull()
  })

  it('without permission to view types: no types', async () => {
    const { loadChampionTypes } = await import('./types-data')
    const { client } = fakeSupabase({ perms: { 'certifications.journey.view': true }, rows })
    expect((await loadChampionTypes(client as never)).types).toBeNull()
  })

  // The club-wide figures come only through the dashboard's shared loader.
  it('no admin client, service key or Super Admin code in this folder', () => {
    for (const f of readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))) {
      const src = readFileSync(`${DIR}/${f}`, 'utf8')
      expect(src, f).not.toMatch(/createAdminClient|SERVICE_ROLE/)
      expect(src, f).not.toMatch(/from\s+['"][^'"]*(supabase\/admin|super-admin)/)
    }
  })
})

describe('key figures', () => {
  const club = { holders: {}, certified: 3, people: 6, pct: 50 }

  it('say who is counted, in the prototype’s words', () => {
    render(h(ChampionCertKpis, { types: { inUse: 2, retired: 1 }, club, waiting: 0 }))
    const text = screen.getByRole('region', { name: 'Key figures' }).textContent!
    expect(text).toContain('Certification types')
    expect(text).toContain('1 retired')
    expect(text).toContain('People holding one')
    expect(text).toContain('50% of 6 active people in your club')
    expect(screen.queryByRole('link', { name: /Review now/ })).toBeNull()
  })

  it('leave out what isn’t available; "Review now" only when something is waiting', () => {
    render(h(ChampionCertKpis, { types: null, club: null, waiting: 4 }))
    expect(screen.queryByText('People holding one')).toBeNull()
    expect(screen.queryByText('Certification types')).toBeNull()
    expect(screen.getByRole('link', { name: /Review now/ }).getAttribute('href')).toBe('/champion/certifications/reviews')
  })

  it('show nothing when no figure is available', () => {
    const { container } = render(h(ChampionCertKpis, { types: null, club: null, waiting: null }))
    expect(container.innerHTML).toBe('')
  })
})

describe('tabs and table', () => {
  it('tabs: types is the current page; Reviews only with the review permission', () => {
    render(h(ChampionCertTabBar, { current: 'types', typeCount: 3, reviews: 2 }))
    expect(screen.getByRole('link', { current: 'page' }).getAttribute('href')).toBe('/champion/certifications')
    expect(screen.getByRole('link', { name: /Reviews 2 waiting for review/ }).getAttribute('href')).toBe('/champion/certifications/reviews')
    cleanup()
    render(h(ChampionCertTabBar, { current: 'types', typeCount: 3, reviews: null }))
    expect(screen.queryByRole('link', { name: /Reviews/ })).toBeNull()
  })

  it('view only: the types with their holders, and no links or buttons', () => {
    const types = [type('a'), type('b', { status: 'retiring', retire_on: '2027-03-31' } as never), type('c', { status: 'retired', created_from_existing: true, validity_value: null, validity_unit: null } as never)]
    const { container } = render(h(ChampionTypesList, { types, holders: { a: 3, b: 4 } }))
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map(c => c.textContent)).toEqual(['Certification', 'Code', 'Validity', 'Offered', 'Status', 'Holders'])
    expect(within(table).getAllByRole('row').slice(1).map(r => r.lastElementChild!.textContent)).toEqual(['3', '4', '0'])
    expect(table.textContent).toContain('Active · retires')
    expect(table.textContent).toContain('Retired')
    expect(table.textContent).toContain('Lifetime (no expiry)')
    expect(table.textContent).toContain('Created from earlier certification records')
    expect(container.querySelectorAll('a, button')).toHaveLength(0)
  })

  it('no Holders column without the journey permission; the live messages otherwise', () => {
    render(h(ChampionTypesList, { types: [type('a')], holders: null }))
    expect(screen.queryByRole('columnheader', { name: 'Holders' })).toBeNull()
    cleanup()
    render(h(ChampionTypesList, { types: null, holders: null }))
    expect(screen.getByText('You don’t have permission to view certification types.')).toBeTruthy()
    cleanup()
    render(h(ChampionTypesList, { types: [], holders: {} }))
    expect(screen.getByText('No certification types yet.')).toBeTruthy()
  })
})
