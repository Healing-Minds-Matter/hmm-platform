import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CLUB_CSV_COLUMNS } from '@/lib/club-rules'

// A stand-in for the Supabase client with just what the club actions use:
// the signed-in user, their profile role, the clubs list and club inserts.
const db = vi.hoisted(() => ({
  role: 'super_admin' as string,
  // savedMeanwhile: created by someone else after the list was read, so only
  // the database's unique index sees it.
  clubs: [] as { id: string; name: string; club_code: string | null; savedMeanwhile?: boolean }[],
  inserts: [] as Record<string, unknown>[],
  audit: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
    from(table: string) {
      if (table === 'profiles') {
        return { select: () => ({ eq: () => ({ single: async () => ({ data: { role: db.role } }) }) }) }
      }
      if (table === 'clubs') {
        return {
          select: async () => ({
            data: db.clubs.filter(c => !c.savedMeanwhile).map(({ name, club_code }) => ({ name, club_code })),
            error: null,
          }),
          update: (row: Record<string, unknown>) => ({
            eq: () => ({ select: async () => { db.updates.push(row); return { data: [{ id: 'club-0' }], error: null } } }),
          }),
          insert: (row: { name: string; club_code: string }) => ({
            select: () => ({
              single: async () => {
                // Mirrors the real unique indexes (case-sensitive in the database).
                if (db.clubs.some(c => c.name === row.name)) {
                  return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "clubs_name_key"' } }
                }
                const id = `club-${db.clubs.length + 1}`
                db.inserts.push(row)
                db.clubs.push({ id, name: row.name, club_code: row.club_code })
                return { data: { id }, error: null }
              },
            }),
          }),
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  }),
}))
// The single-club form asks the shared guard (release step 20); the guard
// itself is tested in lib/auth/guards.test.ts, so here it just reads db.role.
vi.mock('@/lib/auth/guards.server', async () => {
  const { createClient } = await import('@/lib/supabase/server')
  return {
    requireRole: vi.fn(async (roles: string[], message?: string) => roles.includes(db.role)
      ? { ok: true, caller: { id: 'user-1', role: db.role, clubId: null, supabase: await createClient() } }
      : { ok: false, reason: 'forbidden', message: message ?? 'You don’t have permission to do this.' }),
  }
})
vi.mock('@/lib/audit', () => ({ writeAuditLog: vi.fn(async (entry: Record<string, unknown>) => { db.audit.push(entry) }) }))
vi.mock('@/lib/delegations.server', () => ({ endDelegationsForDeactivatedUser: vi.fn(), endDelegationsForMovedUser: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('redirect') }) }))

import { revalidatePath } from 'next/cache'
import { createClubAction, createClubsBulkAction, updateClubAction } from '@/actions/clubs'

const HEADER = CLUB_CSV_COLUMNS.join(',')

function csvForm(text: string, intent: 'check' | 'save' = 'save') {
  const form = new FormData()
  form.set('csv_file', new File([text], 'clubs.csv', { type: 'text/csv' }))
  form.set('intent', intent)
  return form
}

const MIXED_FILE = `${CLUB_CSV_COLUMNS.join(',')}
Rotaract Club of Colombo,RAC-001,"12 Galle Rd, Colombo 03",Colombo,colombo@example.com,077 123 4567,City club
Rotaract Club of Kandy,RAC-002,,Colombo,,,
Rotaract Club of Matara,rac-009,Matara,Matara,,,

Rotaract Club of Jaffna,RAC-004,Jaffna,Jaffna,jaffna@,,
Rotaract Club of Negombo,RAC-001,Negombo,Colombo,,,
Rotaract Club of Kurunegala,RAC-006,Kurunegala,Kurunegala,,0372 222 333,`

const MIXED_PROBLEMS = [
  { row: 3, label: 'Rotaract Club of Kandy', status: 'failed', error: 'Address is required.' },
  { row: 4, label: 'Rotaract Club of Matara', status: 'failed', error: 'Club code "rac-009" is already taken. Please choose a unique code.' },
  { row: 6, label: 'Rotaract Club of Jaffna', status: 'failed', error: 'Enter a valid contact email, e.g. club@example.com.' },
]
const ROW_7_CHECK = { row: 7, label: 'Rotaract Club of Negombo', status: 'failed', error: 'Same club code as row 2 in this file.' }
const ROW_7_SAVE = { row: 7, label: 'Rotaract Club of Negombo', status: 'failed', error: 'Club code "RAC-001" is already taken. Please choose a unique code.' }

beforeEach(() => {
  db.role = 'super_admin'
  db.clubs = [{ id: 'club-0', name: 'Rotaract Club of Galle', club_code: 'RAC-009' }]
  db.inserts = []
  db.audit = []
  db.updates = []
  vi.mocked(revalidatePath).mockClear()
})

describe('createClubsBulkAction', () => {
  it('rejects a Champion and creates nothing', async () => {
    db.role = 'champion'
    const state = await createClubsBulkAction(null, csvForm(`${HEADER}\nClub A,RAC-1,Colombo,Colombo,,,`))
    expect(state).toEqual({ error: 'Only Super Admins can add clubs.' })
    expect(db.inserts).toHaveLength(0)
  })

  it('rejects a Gatekeeper too', async () => {
    db.role = 'gatekeeper'
    expect(await createClubsBulkAction(null, csvForm(`${HEADER}\nClub A,RAC-1,Colombo,Colombo,,,`))).toEqual({
      error: 'Only Super Admins can add clubs.',
    })
  })

  it('check step: previews a mixed file and saves nothing', async () => {
    const state = await createClubsBulkAction(null, csvForm(MIXED_FILE, 'check'))
    expect(state).toEqual({
      intent: 'check',
      results: [
        { row: 2, label: 'Rotaract Club of Colombo', status: 'ready' },
        ...MIXED_PROBLEMS,
        ROW_7_CHECK,
        { row: 8, label: 'Rotaract Club of Kurunegala', status: 'ready' },
      ],
    })
    expect(db.inserts).toHaveLength(0)
    expect(db.audit).toHaveLength(0)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('save step: creates only the valid rows of a mixed file and reports every row', async () => {
    const state = await createClubsBulkAction(null, csvForm(MIXED_FILE, 'save'))

    expect(state).toEqual({
      intent: 'save',
      results: [
        { row: 2, label: 'Rotaract Club of Colombo', status: 'created' },
        ...MIXED_PROBLEMS,
        ROW_7_SAVE,
        { row: 8, label: 'Rotaract Club of Kurunegala', status: 'created' },
      ],
    })
    expect(db.inserts).toEqual([
      {
        name: 'Rotaract Club of Colombo', club_code: 'RAC-001', location: '12 Galle Rd, Colombo 03', district: 'Colombo',
        contact_email: 'colombo@example.com', contact_phone: '+94771234567', description: 'City club', created_by: 'user-1',
      },
      {
        name: 'Rotaract Club of Kurunegala', club_code: 'RAC-006', location: 'Kurunegala', district: 'Kurunegala',
        contact_email: null, contact_phone: '+94372222333', description: null, created_by: 'user-1',
      },
    ])
    expect(db.audit).toEqual([
      { actorId: 'user-1', action: 'club.created', entityType: 'club', entityId: 'club-2',
        details: { club_code: 'RAC-001', name: 'Rotaract Club of Colombo', district: 'Colombo', source: 'bulk_csv' } },
      { actorId: 'user-1', action: 'club.created', entityType: 'club', entityId: 'club-3',
        details: { club_code: 'RAC-006', name: 'Rotaract Club of Kurunegala', district: 'Kurunegala', source: 'bulk_csv' } },
    ])
    expect(revalidatePath).toHaveBeenCalledWith('/super-admin/clubs')
  })

  it('rejects a wrong header and creates nothing', async () => {
    const state = await createClubsBulkAction(null, csvForm('name,code,location\nClub A,RAC-1,Colombo'))
    expect(state).toEqual({ error: `The first row of the file must be exactly: ${HEADER}` })
    expect(db.inserts).toHaveLength(0)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('rejects more than 50 rows and creates nothing', async () => {
    const rows = Array.from({ length: 51 }, (_, i) => `Club ${i},C-${i},Colombo,Colombo,,,`).join('\n')
    expect(await createClubsBulkAction(null, csvForm(`${HEADER}\n${rows}`))).toEqual({
      error: 'The CSV has 51 rows — maximum is 50 per upload.',
    })
    expect(db.inserts).toHaveLength(0)
  })

  it('save step re-checks: a club added since the preview is skipped, not duplicated', async () => {
    const file = `${HEADER}\nRotaract Club of Ella,RAC-020,Ella,Badulla,,,`
    expect(await createClubsBulkAction(null, csvForm(file, 'check'))).toMatchObject({ results: [{ status: 'ready' }] })
    db.clubs.push({ id: 'club-z', name: 'Someone Else Club', club_code: 'rac-020' })
    expect(await createClubsBulkAction(null, csvForm(file, 'save'))).toMatchObject({
      results: [{ status: 'failed', error: 'Club code "RAC-020" is already taken. Please choose a unique code.' }],
    })
    expect(db.inserts).toHaveLength(0)
  })

  it('treats a missing intent as a check, never a save', async () => {
    const form = csvForm(`${HEADER}\nClub A,RAC-1,Colombo,Colombo,,,`)
    form.delete('intent')
    expect(await createClubsBulkAction(null, form)).toMatchObject({ intent: 'check', results: [{ status: 'ready' }] })
    expect(db.inserts).toHaveLength(0)
  })

  it('turns a clash only the database can see into a plain message', async () => {
    db.clubs.push({ id: 'club-y', name: 'Twin Club', club_code: null, savedMeanwhile: true })
    const state = await createClubsBulkAction(null, csvForm(`${HEADER}\nTwin Club,TW-1,Colombo,Colombo,,,`))
    expect(state).toMatchObject({ results: [{ row: 2, error: 'A club with that name already exists.' }] })
  })
})

describe('createClubAction (single form) uses the same rules', () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(fields)) f.set(k, v)
    return f
  }

  it('creates a club and writes the usual audit entry', async () => {
    const state = await createClubAction(null, form({ club_code: 'RAC-020', name: 'Rotaract Club of Ella', location: 'Ella', district: 'Badulla' }))
    expect(state).toEqual({ success: true })
    expect(db.audit).toEqual([
      { actorId: 'user-1', action: 'club.created', entityType: 'club', entityId: 'club-2',
        details: { club_code: 'RAC-020', name: 'Rotaract Club of Ella', district: 'Badulla' } },
    ])
  })

  it('refuses a Champion and creates nothing', async () => {
    db.role = 'champion'
    const state = await createClubAction(null, form({ club_code: 'RAC-020', name: 'Rotaract Club of Ella', location: 'Ella', district: 'Badulla' }))
    expect(state?.error).toBe('Only Super Admins can add clubs.')
    expect(db.inserts).toHaveLength(0)
    expect(db.audit).toHaveLength(0)
  })

  it('treats codes as duplicates regardless of capitals', async () => {
    const state = await createClubAction(null, form({ club_code: 'rac-009', name: 'New', location: 'Galle', district: 'Galle' }))
    expect(state?.error).toBe('Club code "rac-009" is already taken. Please choose a unique code.')
    expect(state?.values?.club_code).toBe('rac-009')
  })

  // Sheet row 32: server errors come back tied to their field.
  it('ties server-side errors to the field they are about', async () => {
    expect((await createClubAction(null, form({ club_code: 'rac-009', name: 'New', location: 'Galle', district: 'Galle' })))?.fieldErrors)
      .toEqual({ club_code: 'Club code "rac-009" is already taken. Please choose a unique code.' })
    expect((await createClubAction(null, form({ club_code: 'RAC-030', name: 'X', location: '' })))?.fieldErrors)
      .toEqual({ location: 'Address is required.' })
    expect((await createClubAction(null, form({ club_code: 'RAC-031', name: 'Y', location: 'Kandy', district: 'Kandy', contact_email: 'nope' })))?.fieldErrors)
      .toEqual({ contact_email: 'Enter a valid contact email, e.g. club@example.com.' })
    expect((await createClubAction(null, form({ club_code: 'RAC-032', name: 'Z', location: 'Kandy' })))?.fieldErrors)
      .toEqual({ district: 'District is required.' })
    expect((await createClubAction(null, form({ club_code: 'RAC-033', name: 'Z2', location: 'Kandy', district: 'Negombo' })))?.fieldErrors)
      .toEqual({ district: 'Choose one of the 25 Sri Lanka districts or Maldives.' })
  })
})

describe('updateClubAction (HMM-147: the same email and phone checks as creating a club)', () => {
  const edit = (over: Record<string, string> = {}) => {
    const form = new FormData()
    const fields = { club_id: 'club-0', name: 'Rotaract Club of Galle', location: 'Galle', district: 'Galle', contact_email: '', contact_phone: '', ...over }
    for (const [k, v] of Object.entries(fields)) form.set(k, v)
    return updateClubAction(null, form)
  }

  it('refuses a badly formed contact email and saves nothing', async () => {
    const msg = 'Enter a valid contact email, e.g. club@example.com.'
    expect(await edit({ contact_email: 'galle@' })).toEqual({ error: msg, fieldErrors: { contact_email: msg } })
    expect(db.updates).toEqual([])
  })

  it('refuses a phone number that isn’t one and saves nothing', async () => {
    const state = await edit({ contact_phone: '12ab' })
    expect(state?.fieldErrors?.contact_phone).toBeTruthy()
    expect(db.updates).toEqual([])
  })

  it('saves good details, with the phone stored in the same form as when creating', async () => {
    expect(await edit({ contact_email: 'galle@example.com', contact_phone: '077 123 4567' })).toEqual({ success: true })
    expect(db.updates).toEqual([expect.objectContaining({ contact_email: 'galle@example.com', contact_phone: '+94771234567' })])
  })

  it('still lets both be left empty', async () => {
    expect(await edit()).toEqual({ success: true })
    expect(db.updates).toEqual([expect.objectContaining({ contact_email: null, contact_phone: null })])
  })
})
