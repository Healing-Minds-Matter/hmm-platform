import { beforeEach, describe, expect, it, vi } from 'vitest'

// W4: "Keep deactivated" for someone paused with their club.
type Row = { id: string; role: string; is_active: boolean; deactivation_reason: string | null; deactivated_club_id: string | null }
const ID = '11111111-1111-4111-8111-111111111111'
const db: { role: string; row: Row | null; audit: Record<string, unknown>[]; updates: Record<string, unknown>[] } = { role: 'super_admin', row: null, audit: [], updates: [] }

function client() {
  return {
    from: () => {
      let patch: Record<string, unknown> | null = null
      const filters: Record<string, unknown> = {}
      const q = {
        select: () => q,
        update: (p: Record<string, unknown>) => { patch = p; return q },
        eq: (k: string, v: unknown) => { filters[k] = v; return q },
        maybeSingle: async () => ({ data: db.row }),
        then: (res: (v: unknown) => void) => {
          const r = db.row
          const match = r && Object.entries(filters).every(([k, v]) => (r as Record<string, unknown>)[k] === v)
          if (patch && match) { Object.assign(r!, patch); db.updates.push(patch) }
          res({ data: match ? [{ id: r!.id }] : [], error: null })
        },
      }
      return q
    },
  }
}

vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/guards.server', () => ({
  requireRole: vi.fn(async (roles: string[], message: string) => roles.includes(db.role)
    ? { ok: true, caller: { id: 'admin', supabase: client() } }
    : { ok: false, reason: 'forbidden', message }),
}))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn(async (e: Record<string, unknown>) => { db.audit.push(e) }) }))
vi.mock('@/lib/login-redirect.server', () => ({ loginPath: async () => '/login' }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('redirect') }) }))

const { keepDeactivatedAction } = await import('./keep-deactivated')
const form = (id = ID) => { const f = new FormData(); f.set('person_id', id); return f }

beforeEach(() => {
  db.role = 'super_admin'; db.audit = []; db.updates = []
  db.row = { id: ID, role: 'champion', is_active: false, deactivation_reason: 'club_deactivated', deactivated_club_id: 'club-1' }
})

describe('keepDeactivatedAction', () => {
  it('turns a club pause into a manual deactivation, so restarting the club leaves them off', async () => {
    expect(await keepDeactivatedAction({}, form())).toEqual({ done: true })
    expect(db.row).toMatchObject({ is_active: false, deactivation_reason: 'manual', deactivated_club_id: null })
    expect(db.audit[0]).toMatchObject({ action: 'champion.kept_deactivated', entityId: ID })
  })
  it('works for Gatekeepers too', async () => {
    db.row!.role = 'gatekeeper'
    expect(await keepDeactivatedAction({}, form())).toEqual({ done: true })
    expect(db.audit[0]).toMatchObject({ action: 'gatekeeper.kept_deactivated' })
  })
  it('refuses someone who is active or was deactivated by hand', async () => {
    db.row!.is_active = true
    expect((await keepDeactivatedAction({}, form())).error).toMatch(/paused with their club/)
    db.row!.is_active = false; db.row!.deactivation_reason = 'manual'
    expect((await keepDeactivatedAction({}, form())).error).toMatch(/paused with their club/)
    expect(db.updates).toEqual([])
  })
  it('is for Super Admins only', async () => {
    db.role = 'champion'
    expect((await keepDeactivatedAction({}, form())).error).toBeTruthy()
    expect(db.updates).toEqual([])
  })
  it('refuses a bad id or a Super Admin account', async () => {
    expect((await keepDeactivatedAction({}, form('nope'))).error).toBe('Person not found.')
    db.row!.role = 'super_admin'
    expect((await keepDeactivatedAction({}, form())).error).toBe('Person not found.')
  })
})
