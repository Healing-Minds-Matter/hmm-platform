import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Create/Edit Resource with managed categories (sheet row 26) and field-level
// errors (sheet row 32). The database is faked; its own rules (inactive
// category refused, in-use category can't be deleted) are in
// supabase/tests/resource-categories-rls.mjs.
const db = vi.hoisted(() => ({
  categories: [
    { id: 'active', name: 'Guides & Protocols', is_active: true },
    { id: 'retired', name: 'Training', is_active: false },
  ],
  existing: { category_id: 'retired', status: 'published', publication_date: '2026-01-01' } as Record<string, unknown>,
  inserts: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } } }),
      // A verified (aal2) session, as a Super Admin has after two-step verification (Review Finding 8).
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null }) },
    },
    from: (table: string) => {
      if (table === 'resource_categories') return { select: async () => ({ data: db.categories }) }
      // The caller (read by the shared guard): an active Super Admin.
      if (table === 'profiles') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'super_admin', club_id: null, is_active: true } }) }) }) }
      return {
        select: () => ({ eq: () => ({ single: async () => ({ data: db.existing }) }) }),
        insert: (row: Record<string, unknown>) => {
          db.inserts.push(row)
          return { select: () => ({ single: async () => ({ data: { id: 'r1' }, error: null }) }) }
        },
        update: (row: Record<string, unknown>) => { db.updates.push(row); return { eq: async () => ({ error: null }) } },
      }
    },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ storage: { from: () => ({ remove: vi.fn() }) } }) }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('redirect') }) }))

import { createResourceAction, updateResourceAction } from '@/actions/resources'

function articleForm(fields: Record<string, string>) {
  const f = new FormData()
  f.set('type', 'article')
  f.set('title', 'How to listen')
  f.set('content_text', 'Full text')
  f.set('publication_date', '2099-01-01') // far future: these tests aren't about dates
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

beforeEach(() => { db.inserts = []; db.updates = [] })

describe('create resource', () => {
  it('saves the chosen category id (the database fills in the name)', async () => {
    expect(await createResourceAction(null, articleForm({ category_id: 'active' }))).toEqual({ success: true })
    expect(db.inserts[0]).toMatchObject({ category_id: 'active' })
    expect(db.inserts[0]).not.toHaveProperty('category')
  })
  it('refuses a deactivated or unknown category, next to the Category field', async () => {
    expect(await createResourceAction(null, articleForm({ category_id: 'retired' }))).toEqual({
      error: 'The category "Training" has been deactivated. Choose an active category.',
      fieldErrors: { category_id: 'The category "Training" has been deactivated. Choose an active category.' },
    })
    expect((await createResourceAction(null, articleForm({ category_id: 'made-up' })))?.fieldErrors)
      .toEqual({ category_id: 'Choose a category from the list.' })
    expect(db.inserts).toEqual([])
  })
  it('ties missing required fields to their field', async () => {
    expect((await createResourceAction(null, articleForm({ category_id: 'active', title: '' })))?.fieldErrors)
      .toEqual({ title: 'Title is required.' })
    expect((await createResourceAction(null, articleForm({ category_id: 'active', content_text: '' })))?.fieldErrors)
      .toEqual({ content_text: 'Provide article content or an external link.' })
  })
})

// HMM-491: the Create form has no publication date, so it defaults to today in
// Sri Lanka. The server runs on UTC, which is still on yesterday until 05:30.
describe('default publication date of a new resource', () => {
  afterEach(() => { vi.useRealTimers() })

  async function savedDate(now: string, fields: Record<string, string> = {}) {
    vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] })
    const f = articleForm({ category_id: 'active' })
    f.delete('publication_date')
    for (const [k, v] of Object.entries(fields)) f.set(k, v)
    expect(await createResourceAction(null, f)).toEqual({ success: true })
    return db.inserts[0].publication_date
  }

  it.each(['publish', 'draft'])('is the Sri Lanka date at 05:00 in Sri Lanka (23:30 UTC the day before): %s', async (intent) => {
    expect(await savedDate('2026-12-14T23:30:00Z', { intent })).toBe('2026-12-15')
  })
  it('is the same day at midday', async () => {
    expect(await savedDate('2026-12-15T06:30:00Z')).toBe('2026-12-15')
  })
  it('keeps a date that was sent with the form', async () => {
    expect(await savedDate('2026-12-14T23:30:00Z', { publication_date: '2027-01-20' })).toBe('2027-01-20')
  })
  it('is never worked out from the UTC date (source guard)', () => {
    expect(readFileSync('actions/resources.ts', 'utf8')).not.toMatch(/toISOString\(\)\s*\.slice\(0,\s*10\)/)
  })
})

describe('edit resource', () => {
  it('lets a resource keep its own deactivated category', async () => {
    const f = articleForm({ category_id: 'retired', resource_id: '44444444-4444-4444-8444-444444444444', intent: 'publish', publication_date: '2026-01-01' }) // unchanged date: not a date test
    expect(await updateResourceAction(null, f)).toEqual({ success: true })
    expect(db.updates[0]).toMatchObject({ category_id: 'retired' })
  })
  it("won't move a resource to a deactivated category", async () => {
    db.existing = { ...db.existing, category_id: 'active' }
    const f = articleForm({ category_id: 'retired', resource_id: '44444444-4444-4444-8444-444444444444', intent: 'publish', publication_date: '2026-01-01' }) // unchanged date: not a date test
    expect((await updateResourceAction(null, f))?.fieldErrors).toEqual({
      category_id: 'The category "Training" has been deactivated. Choose an active category.',
    })
    expect(db.updates).toEqual([])
  })
})
