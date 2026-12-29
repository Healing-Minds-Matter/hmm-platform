import { beforeEach, describe, expect, it, vi } from 'vitest'

// Creating and editing announcements with several clubs or all clubs. The
// database is faked: what matters here is what reaches save_announcement.
// The database's own rules are tested in supabase/tests/announcement-clubs-rls.mjs.
const db = vi.hoisted(() => ({
  caller: { role: 'super_admin' as string, club_id: null as string | null },
  existing: { id: 'ann-1', is_all_clubs: false, announcement_clubs: [{ club_id: 'old-club' }] } as Record<string, unknown> | null,
  rpcCalls: [] as Record<string, unknown>[],
  rpcError: null as { code?: string; message: string } | null,
  allowed: { publish_club_announcements: true, delete_announcements: false } as Record<string, boolean>,
  deleted: [] as string[],
  softDelete: { data: true as boolean | null, error: null as { code?: string; message: string } | null },
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    from: (table: string) => ({
      select: () => {
        if (table === 'profiles') return { eq: () => ({ single: async () => ({ data: db.caller }) }) }
        if (table === 'clubs') return { eq: async () => ({ data: [{ id: 'own-club' }, { id: 'club-a' }, { id: 'club-b' }] }) }
        return { eq: () => ({ maybeSingle: async () => ({ data: db.existing }) }) }
      },
      delete: () => ({ eq: async (_c: string, id: string) => { db.deleted.push(id); return { error: null } } }),
    }),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn === 'cert_can') return { data: db.allowed[args.p_permission as string] === true }
      // Deleting is a soft delete through this database function now.
      if (fn === 'soft_delete_announcement') {
        if (db.softDelete.data === true && !db.softDelete.error) db.deleted.push(args.p_id as string)
        return db.softDelete
      }
      db.rpcCalls.push(args)
      return { data: db.rpcError ? null : 'ann-new', error: db.rpcError }
    },
  }),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn() }))
// Records every call on the admin client's query builder.
const adminDb = vi.hoisted(() => ({ calls: [] as unknown[][] }))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      adminDb.calls.push(['from', table])
      const b: Record<string, unknown> = {}
      for (const m of ['select', 'in', 'eq', 'or', 'not', 'order', 'limit']) b[m] = (...a: unknown[]) => { adminDb.calls.push([m, ...a]); return b }
      b.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok)
      return b
    },
  }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('redirect') }) }))

import { createAnnouncementAction, deleteAnnouncementAction, updateAnnouncementAction } from '@/actions/announcements'

function form(audience: string, scope: 'all' | 'selected' | null, clubIds: string[] = []) {
  const f = new FormData()
  f.set('title', 'Notice')
  f.set('body', 'Hello')
  f.set('publish_date', '2026-11-01')
  f.set('audience', audience)
  if (scope) f.set('club_scope', scope)
  for (const id of clubIds) f.append('club_ids', id)
  return f
}

beforeEach(() => {
  db.caller = { role: 'super_admin', club_id: null }
  db.rpcCalls = []
  db.rpcError = null
  db.allowed = { publish_club_announcements: true, delete_announcements: false }
  db.deleted = []
})

describe('Super Admin', () => {
  it('posts to several clubs', async () => {
    expect(await createAnnouncementAction(null, form('specific_clubs', 'selected', ['club-a', 'club-b']))).toEqual({ success: true })
    expect(db.rpcCalls[0]).toMatchObject({ p_announcement_id: null, p_audience: 'specific_clubs', p_is_all_clubs: false, p_club_ids: ['club-a', 'club-b'] })
  })

  it('posts to all clubs', async () => {
    expect(await createAnnouncementAction(null, form('specific_clubs', 'all'))).toEqual({ success: true })
    expect(db.rpcCalls[0]).toMatchObject({ p_is_all_clubs: true, p_club_ids: [] })
  })

  it('must pick a club for Specific Cohort', async () => {
    expect(await createAnnouncementAction(null, form('specific_clubs', 'selected'))).toEqual({
      error: 'Please choose at least one club.', fieldErrors: { club_ids: 'Please choose at least one club.' },
    })
    expect(db.rpcCalls).toHaveLength(0)
  })

  it('keeps an inactive club the announcement already has when editing', async () => {
    const f = form('specific_clubs', 'selected', ['old-club', 'club-a'])
    f.set('announcement_id', 'ann-1')
    expect(await updateAnnouncementAction(null, f)).toEqual({ success: true })
    expect(db.rpcCalls[0]).toMatchObject({ p_announcement_id: 'ann-1', p_club_ids: ['old-club', 'club-a'] })
  })

  it('other audiences save no clubs', async () => {
    expect(await createAnnouncementAction(null, form('gatekeepers', 'selected', ['club-a']))).toEqual({ success: true })
    expect(db.rpcCalls[0]).toMatchObject({ p_audience: 'gatekeepers', p_is_all_clubs: false, p_club_ids: [] })
  })
})

describe('Champion', () => {
  it('always posts to their own club only, whatever is sent', async () => {
    db.caller = { role: 'champion', club_id: 'own-club' }
    expect(await createAnnouncementAction(null, form('specific_clubs', 'all'))).toEqual({ success: true })
    expect(await createAnnouncementAction(null, form('specific_clubs', 'selected', ['club-a', 'club-b']))).toEqual({ success: true })
    for (const call of db.rpcCalls) expect(call).toMatchObject({ p_audience: 'specific_clubs', p_is_all_clubs: false, p_club_ids: ['own-club'] })
  })
})

it('turns a database refusal into plain words', async () => {
  db.rpcError = { code: '42501', message: 'new row violates row-level security policy for table "announcement_clubs"' }
  expect(await createAnnouncementAction(null, form('specific_clubs', 'selected', ['club-a']))).toEqual({
    error: "You don't have permission to do that for this announcement or club.",
  })
})

// Sheet row 61: Champions are limited by their permissions — checked on the
// server for direct calls, not only by hiding the buttons.
describe('Champion permissions', () => {
  beforeEach(() => { db.caller = { role: 'champion', club_id: 'own-club' } })

  it('needs publish_club_announcements to create or edit', async () => {
    db.allowed.publish_club_announcements = false
    expect(await createAnnouncementAction(null, form('specific_clubs', 'selected', ['own-club']))).toEqual({
      error: "You don't have permission to publish announcements.",
    })
    const f = form('specific_clubs', 'selected', ['own-club'])
    f.set('announcement_id', 'ann-1')
    expect(await updateAnnouncementAction(null, f)).toEqual({ error: "You don't have permission to edit announcements." })
    expect(db.rpcCalls).toHaveLength(0)
  })

  it('needs delete_announcements to delete', async () => {
    const f = new FormData()
    const ANN = '77777777-7777-4777-8777-777777777777'
    f.set('announcement_id', ANN)
    expect(await deleteAnnouncementAction(f)).toEqual({ error: "You don't have permission to delete announcements." })
    expect(db.deleted).toEqual([])
    db.allowed.delete_announcements = true
    expect(await deleteAnnouncementAction(f)).toEqual({})
    expect(db.deleted).toEqual([ANN])
  })

  it('may narrow to people in their own club', async () => {
    const f = form('specific_clubs', 'selected', ['own-club'])
    f.append('recipient_ids', 'gk-1')
    expect(await createAnnouncementAction(null, f)).toEqual({ success: true })
    expect(db.rpcCalls[0]).toMatchObject({ p_club_ids: ['own-club'], p_recipient_ids: ['gk-1'] })
  })
})

// Sheet rows 71 and 72, checked on the server with field-level errors.
describe('schedule', () => {
  const later = (date: string, time = '', expiryDate = '', expiryTime = '') => {
    const f = form('all', null)
    f.set('schedule_mode', 'later')
    f.set('publish_date', date)
    if (time) f.set('publish_time', time)
    if (expiryDate) f.set('expiry_date', expiryDate)
    if (expiryTime) f.set('expiry_time', expiryTime)
    return f
  }
  const slToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date())

  it('today needs a time', async () => {
    expect((await createAnnouncementAction(null, later(slToday)))?.fieldErrors).toEqual({
      publish_time: 'The publication date is today, so choose a time later than now.',
    })
    expect(db.rpcCalls).toHaveLength(0)
  })

  it('refuses an expiry before the publication', async () => {
    expect((await createAnnouncementAction(null, later('2099-01-02', '10:00', '2099-01-02', '09:00')))?.fieldErrors).toEqual({
      expiry_time: 'The expiry date and time must be after the publication date and time.',
    })
  })

  it('stores Sri Lanka times as UTC', async () => {
    expect(await createAnnouncementAction(null, later('2099-01-02', '10:00', '2099-01-03', '08:30'))).toEqual({ success: true })
    expect(db.rpcCalls[0]).toMatchObject({ p_publish_date: '2099-01-02T04:30:00.000Z', p_expiry_date: '2099-01-03T03:00:00.000Z' })
  })

  it('maps the database refusing an expiry to the expiry field', async () => {
    db.rpcError = { code: '23514', message: 'The expiry date and time must be after the publication date and time.' }
    expect((await createAnnouncementAction(null, later('2099-01-02', '10:00')))?.fieldErrors)
      .toEqual({ expiry_date: 'The expiry date and time must be after the publication date and time.' })
  })
})

// Sheet row 38: the people picker. A Champion sees every Champion and
// Gatekeeper in their own club (read on the server), never another club's.
// HMM-632: searched as you type (at most 25), and picked people looked up by id.
describe('people picker (searchCohortPeopleAction, cohortPeopleByIdsAction)', () => {
  const CLUB_A = '11111111-1111-4111-8111-111111111111'
  const CLUB_B = '22222222-2222-4222-8222-222222222222'
  const PERSON = '33333333-3333-4333-8333-333333333333'
  beforeEach(() => { adminDb.calls = [] })

  it('search: a Champion is limited to their own club, whatever clubs are asked for; name or email, at most 25', async () => {
    db.caller = { role: 'champion', club_id: 'own-club' }
    const { searchCohortPeopleAction } = await import('@/actions/announcements')
    await searchCohortPeopleAction([CLUB_A, CLUB_B], 'ana')
    expect(adminDb.calls).toEqual(expect.arrayContaining([
      ['in', 'club_id', ['own-club']],
      ['in', 'role', ['champion', 'gatekeeper']],
      ['eq', 'is_active', true],
      ['or', 'full_name.ilike."%ana%",email.ilike."%ana%"'],
      ['limit', 25],
    ]))
  })
  it('picked people: looked up by id, still limited to the Champion’s own club', async () => {
    db.caller = { role: 'champion', club_id: 'own-club' }
    const { cohortPeopleByIdsAction } = await import('@/actions/announcements')
    await cohortPeopleByIdsAction([CLUB_A], [PERSON, 'not-an-id'])
    expect(adminDb.calls).toEqual(expect.arrayContaining([['in', 'id', [PERSON]], ['in', 'club_id', ['own-club']], ['eq', 'is_active', true]]))
  })
  it('gives a Gatekeeper nothing, and reads nothing', async () => {
    db.caller = { role: 'gatekeeper', club_id: 'own-club' }
    const { cohortPeopleByIdsAction, searchCohortPeopleAction } = await import('@/actions/announcements')
    expect(await searchCohortPeopleAction([CLUB_A], '')).toEqual([])
    expect(await cohortPeopleByIdsAction([CLUB_A], [PERSON])).toEqual([])
    expect(adminDb.calls).toEqual([])
  })
})

// HMM-464: a delete that doesn't go through says why.
describe('deleting an announcement explains a failure', () => {
  const ANN = '88888888-8888-4888-8888-888888888888'
  function deleteForm(id = ANN) {
    const f = new FormData()
    f.set('announcement_id', id)
    return f
  }
  beforeEach(() => {
    db.caller = { role: 'super_admin', club_id: null }
    db.deleted = []
    db.softDelete = { data: true, error: null }
  })

  it('returns no error when it is deleted', async () => {
    expect(await deleteAnnouncementAction(deleteForm())).toEqual({})
    expect(db.deleted).toEqual([ANN])
  })

  it('says the database refused permission', async () => {
    db.softDelete = { data: null, error: { code: '42501', message: 'permission denied' } }
    expect(await deleteAnnouncementAction(deleteForm())).toEqual({ error: "You don't have permission to delete announcements." })
    expect(db.deleted).toEqual([])
  })

  it('gives a plain message for any other database error', async () => {
    db.softDelete = { data: null, error: { code: 'XX000', message: 'internal detail that must not be shown' } }
    expect(await deleteAnnouncementAction(deleteForm())).toEqual({ error: 'This announcement could not be deleted. Please try again.' })
  })

  it('says when the announcement is already gone', async () => {
    db.softDelete = { data: false, error: null }
    const result = await deleteAnnouncementAction(deleteForm())
    expect(result.error).toMatch(/not found/)
  })

  it('says when the id is not valid', async () => {
    const result = await deleteAnnouncementAction(deleteForm('not-an-id'))
    expect(result.error).toMatch(/not found/)
    expect(db.deleted).toEqual([])
  })
})

// HMM-W1 (Tech Lead review): "everyone" or "chosen people" is explicit.
describe('chosen people is an explicit choice', () => {
  const people = (mode: string | null, ids: string[]) => {
    const f = form('specific_clubs', 'selected', ['club-a'])
    if (mode) f.set('people_mode', mode)
    for (const id of ids) f.append('recipient_ids', id)
    return f
  }

  it('refuses "only people I pick" with nobody picked, and saves nothing', async () => {
    const r = await updateAnnouncementAction(null, (() => { const f = people('chosen', []); f.set('announcement_id', 'ann-1'); return f })())
    expect(r).toMatchObject({ fieldErrors: { recipient_ids: 'Pick at least one person, or choose Everyone.' } })
    expect(db.rpcCalls).toHaveLength(0)
  })

  it('sends the choice to the database', async () => {
    await createAnnouncementAction(null, people('chosen', ['p1']))
    expect(db.rpcCalls[0]).toMatchObject({ p_recipient_ids: ['p1'], p_for_chosen_people: true })
  })

  it('"everyone" drops any picks', async () => {
    await createAnnouncementAction(null, people('everyone', ['p1']))
    expect(db.rpcCalls[0]).toMatchObject({ p_recipient_ids: [], p_for_chosen_people: false })
  })

  it('an older form without the choice works as before', async () => {
    await createAnnouncementAction(null, people(null, ['p1']))
    expect(db.rpcCalls[0]).toMatchObject({ p_for_chosen_people: true })
    db.rpcCalls = []
    await createAnnouncementAction(null, people(null, []))
    expect(db.rpcCalls[0]).toMatchObject({ p_for_chosen_people: false })
  })

  it('other audiences are never for chosen people', async () => {
    const f = form('all', null); f.set('people_mode', 'chosen'); f.append('recipient_ids', 'p1')
    await createAnnouncementAction(null, f)
    expect(db.rpcCalls[0]).toMatchObject({ p_recipient_ids: [], p_for_chosen_people: false })
  })
})
