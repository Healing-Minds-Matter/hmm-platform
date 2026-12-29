// @vitest-environment jsdom
// HMM-551: a Champion sees only the buttons and forms their permissions allow,
// and opening a form's address without the permission shows a message instead
// of the form. Tidiness only: the actions refuse as well
// (actions/champion-permissions.test.ts).
import { createElement as h, type ReactElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => '/champion/gatekeepers',
  useSearchParams: () => new URLSearchParams(),
  redirect: (to: string) => { throw new Error(`redirect ${to}`) },
  notFound: () => { throw new Error('not found') },
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('@/actions/gatekeepers', () => ({
  createGatekeeperAction: vi.fn(), createGatekeepersBulkAction: vi.fn(), resendGatekeeperInviteAction: vi.fn(),
  updateGatekeeperAction: vi.fn(), deactivateGatekeeperAction: vi.fn(), reactivateGatekeeperAction: vi.fn(),
}))
vi.mock('@/actions/certificates', () => ({ addCertificateToManyAction: vi.fn() }))
vi.mock('@/actions/events', () => ({ cancelEventAction: vi.fn(), createEventAction: vi.fn(), updateEventAction: vi.fn() }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/champion/login' }))
vi.mock('@/lib/cert-summary.server', () => ({ loadCertSummary: async () => ({ types: [], byHolder: new Map() }) }))
vi.mock('@/lib/account-setup.server', () => ({ hasSignedIn: async () => false }))
vi.mock('@/components/certifications/certificates-section', () => ({ CertificatesSection: () => null }))
vi.mock('@/app/(dashboard)/super-admin/gatekeepers/[id]/resend-invite-button', () => ({ ResendInviteButton: () => h('button', null, 'Resend welcome email') }))
vi.mock('@/app/(dashboard)/super-admin/events/load-event-for-edit', () => ({
  loadEventForEdit: async () => ({
    ownClub: { id: 'c1', name: 'ZZ Club' },
    event: { id: 'e1', title: 'ZZ Talk', type: 'workshop', type_description: '', event_date: '2026-12-30', start_time: '18:00', end_time: '', venue: 'Hall', facilitator: '', virtual_link: '', max_participants: '', description: '', is_all_clubs: false, club_ids: ['c1'] },
  }),
}))

const ADD = 'manage_gatekeepers_add', IMPORT = 'bulk_import_gatekeepers', EDIT = 'edit_gatekeeper_profiles', DEACTIVATE = 'deactivate_gatekeepers', SCHEDULE = 'schedule_qpr_sessions'
const ALL = [ADD, IMPORT, EDIT, DEACTIVATE, SCHEDULE]
const db = vi.hoisted(() => ({ on: new Set<string>(), failing: false, active: true }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'me' } } }) },
    rpc: async (fn: string, args: { p_permission: string }) => (db.failing
      ? { data: null, error: { message: 'down' } }
      : { data: fn === 'cert_can' && db.on.has(args.p_permission), error: null }),
    from: () => {
      let person = false
      const q: Record<string, unknown> = {}
      q.select = () => q
      q.eq = (column: string) => { if (column === 'role') person = true; return q }
      q.single = async () => ({
        data: person
          ? { id: 'g1', full_name: 'ZZ Person', email: 'zz@example.com', phone: null, preferred_language: 'en', club_id: 'c1', version: 1, gatekeeper_code: 'GK-1', is_active: db.active, deactivation_reason: null }
          : { club_id: 'c1', full_name: 'ZZ Champion', email: 'zzc@example.com', clubs: { id: 'c1', name: 'ZZ Club', is_active: true } },
        error: null,
      })
      return q
    },
  }),
}))

const allow = (...keys: string[]) => { db.on = new Set(keys) }
const without = (...keys: string[]) => allow(...ALL.filter(k => !keys.includes(k)))
type Page = (p: { params: Promise<{ id: string }>; searchParams: Promise<object> }) => Promise<ReactElement | null>
const open = async (load: Promise<{ default: unknown }>) => {
  const page = (await load).default as Page
  render((await page({ params: Promise.resolve({ id: 'g1' }), searchParams: Promise.resolve({}) })) ?? h('i'))
}
beforeEach(() => { allow(...ALL); db.failing = false; db.active = true; nav.back.mockClear(); nav.push.mockClear() })
afterEach(cleanup)

const G = {
  newPage: () => import('@/app/(dashboard)/champion/gatekeepers/new/page'),
  newSheet: () => import('@/app/(dashboard)/champion/gatekeepers/@modal/(.)new/page'),
  editPage: () => import('@/app/(dashboard)/champion/gatekeepers/[id]/edit/page'),
  editSheet: () => import('@/app/(dashboard)/champion/gatekeepers/@modal/(.)[id]/edit/page'),
  reactivatePage: () => import('@/app/(dashboard)/champion/gatekeepers/[id]/reactivate/page'),
  reactivateSheet: () => import('@/app/(dashboard)/champion/gatekeepers/@modal/(.)[id]/reactivate/page'),
  detail: () => import('@/app/(dashboard)/champion/gatekeepers/[id]/page'),
}
const E = {
  newPage: () => import('@/app/(dashboard)/champion/events/new/page'),
  newSheet: () => import('@/app/(dashboard)/champion/events/@modal/(.)new/page'),
  editPage: () => import('@/app/(dashboard)/champion/events/[id]/edit/page'),
  editSheet: () => import('@/app/(dashboard)/champion/events/@modal/(.)[id]/edit/page'),
}

describe('opening a form’s address', () => {
  const cases: [string, () => Promise<{ default: unknown }>, string[], string, boolean, boolean][] = [
    ['Add, full page', G.newPage, [ADD, IMPORT], 'add Gatekeepers', false, true],
    ['Add, side panel', G.newSheet, [ADD, IMPORT], 'add Gatekeepers', true, true],
    ['Edit, full page', G.editPage, [EDIT], 'edit Gatekeepers', false, true],
    ['Edit, side panel', G.editSheet, [EDIT], 'edit Gatekeepers', true, true],
    ['Reactivate, full page', G.reactivatePage, [DEACTIVATE], 'reactivate Gatekeepers', false, false],
    ['Reactivate, side panel', G.reactivateSheet, [DEACTIVATE], 'reactivate Gatekeepers', true, false],
    ['Schedule event, full page', E.newPage, [SCHEDULE], 'schedule events', false, true],
    ['Schedule event, side panel', E.newSheet, [SCHEDULE], 'schedule events', true, true],
    ['Edit event, full page', E.editPage, [SCHEDULE], 'edit events', false, true],
    ['Edit event, side panel', E.editSheet, [SCHEDULE], 'edit events', true, true],
  ]
  it.each(cases)('%s: the form with the permission, a message without it', async (_name, page, needs, doing, sheet, active) => {
    db.active = active
    await open(page())
    expect(document.querySelector('form')).toBeTruthy()
    expect(screen.queryByText(/You don't have permission to (add Gatekeepers|edit|reactivate|schedule)/)).toBeNull()
    cleanup()

    without(...needs)
    await open(page())
    expect(document.querySelector('form')).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain(`You don't have permission to ${doing}. Ask a Super Admin to turn on “`)
    expect(!!screen.queryByRole('dialog')).toBe(sheet)
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).pop()!)
    expect(nav.back).toHaveBeenCalledTimes(sheet ? 1 : 0)
    expect(nav.push).toHaveBeenCalledTimes(sheet ? 0 : 1)
  })

  it('if the permissions can’t be read, the form stays closed', async () => {
    db.failing = true
    await open(G.newPage())
    expect(document.querySelector('form')).toBeNull()
    expect(screen.getByRole('alert')).toBeTruthy()
  })
})

describe('Add New Gatekeeper: only the ways they may use', () => {
  it('both: two tabs', async () => {
    await open(G.newSheet())
    expect(screen.getAllByRole('tab')).toHaveLength(2)
    expect(document.querySelector('[name=full_name]')).toBeTruthy()
  })
  it('Add only: the one-person form, no tabs', async () => {
    without(IMPORT)
    await open(G.newSheet())
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    expect(screen.queryByRole('tabpanel')).toBeNull()
    expect(document.querySelector('[name=full_name]')).toBeTruthy()
    expect(document.querySelector('[name=csv_file]')).toBeNull()
  })
  it('CSV import only: the upload, no tabs', async () => {
    without(ADD)
    await open(G.newSheet())
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    expect(document.querySelector('[name=csv_file]')).toBeTruthy()
    expect(document.querySelector('[name=full_name]')).toBeNull()
  })
})

describe('the Edit panel', () => {
  it('Deactivate only with its permission; the status and saving stay', async () => {
    await open(G.editSheet())
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeTruthy()
    cleanup()
    without(DEACTIVATE)
    await open(G.editSheet())
    expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull()
    expect(screen.getByText('Account status')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Save Changes/ })).toBeTruthy()
  })
})

describe('the Gatekeeper’s page', () => {
  const shown = () => ({
    edit: !!document.querySelector('a[href$="/g1/edit"]'),
    resend: !!screen.queryByRole('button', { name: 'Resend welcome email' }),
    deactivate: !!screen.queryByRole('button', { name: 'Deactivate' }),
    reactivate: !!document.querySelector('a[href$="/g1/reactivate"]'),
  })
  it('each button follows its own permission', async () => {
    const all = { edit: true, resend: true, deactivate: true, reactivate: false }
    for (const [off, expected] of [
      [[], all],
      [[EDIT], { ...all, edit: false }],
      [[DEACTIVATE], { ...all, deactivate: false }],
      [[ADD], all],      // Resend welcome email: Add or CSV import is enough
      [[IMPORT], all],
      [[ADD, IMPORT], { ...all, resend: false }],
    ] as [string[], object][]) {
      without(...off)
      await open(G.detail())
      expect(shown(), `off: ${off}`).toEqual(expected)
      cleanup()
    }
  })
  it('Reactivate follows Deactivate', async () => {
    db.active = false
    await open(G.detail())
    expect(shown().reactivate).toBe(true)
    cleanup()
    without(DEACTIVATE)
    await open(G.detail())
    expect(shown().reactivate).toBe(false)
  })
})

describe('the Gatekeepers list', () => {
  const show = async (may: object) => {
    const { GatekeepersList } = await import('./gatekeepers-list')
    const { championGatekeeperParams } = await import('@/lib/champion/gatekeepers')
    const row = (id: string, is_active: boolean) => ({
      id, full_name: `ZZ ${id}`, email: `${id}@example.com`, phone: null, gatekeeper_code: null, preferred_language: 'en', deactivation_reason: null,
      is_active, status: is_active ? 'none' : 'inactive', certs: [], isSelf: false,
    })
    render(h(GatekeepersList, {
      rows: [row('on', true), row('off', false)], shared: null, params: championGatekeeperParams({}), clubName: 'ZZ Club', summaryTypes: [], mayRenew: false,
      page: { page: 1, total: 2, totalPages: 1, showingFrom: 1, showingTo: 2 }, selfListed: false, bulk: null, today: '2026-12-22',
      may: { add: true, bulkImport: true, edit: true, deactivate: true, ...may },
    } as never))
    const has = (path: string) => !!document.querySelector(`a[href="/champion/gatekeepers/${path}"]`)
    const result = { add: has('new'), edit: has('on/edit'), reactivate: has('off/reactivate'), view: has('on') && has('off') }
    cleanup()
    return result
  }
  it('each button follows its own permission; viewing always stays', async () => {
    const all = { add: true, edit: true, reactivate: true, view: true }
    expect(await show({})).toEqual(all)
    expect(await show({ add: false })).toEqual(all)          // CSV import still opens the panel
    expect(await show({ bulkImport: false })).toEqual(all)
    expect(await show({ add: false, bulkImport: false })).toEqual({ ...all, add: false })
    expect(await show({ edit: false })).toEqual({ ...all, edit: false })
    expect(await show({ deactivate: false })).toEqual({ ...all, reactivate: false })
  })
})

describe('reading permissions to draw a page', () => {
  it('records nothing in the audit log', async () => {
    const { writeAuditLog } = await import('@/lib/audit')
    allow()
    for (const page of [G.newPage, G.editPage, G.detail, E.newPage]) { await open(page()); cleanup() }
    expect(writeAuditLog).not.toHaveBeenCalled()
  })
})
