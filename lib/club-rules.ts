// One set of rules for creating clubs, used by both the single "Create New
// Club" form and the bulk CSV upload (actions/clubs.ts). Nothing here talks
// to the database directly — the caller passes in the existing clubs and the
// insert — so the rules can be unit-tested.

import { parsePhone } from '@/lib/phone'
import type { CsvUpload } from '@/lib/csv'
import { PROBLEM_COLUMN, type BulkIntent, type BulkRowResult } from '@/lib/bulk-upload'
import { normaliseDistrict } from '@/lib/districts'

export type ClubInput = {
  name?: string | null
  code?: string | null
  address?: string | null
  district?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  description?: string | null
}

// Ready to insert into public.clubs.
export type ClubFields = {
  name: string
  club_code: string
  location: string
  district: string
  description: string | null
  contact_email: string | null
  contact_phone: string | null
}

export type ExistingClub = { name: string; club_code: string | null }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// `field` names the form input the error belongs to (sheet row 32).
export type ClubField = 'club_code' | 'name' | 'location' | 'district' | 'contact_email' | 'contact_phone'

export function validateClubFields(input: ClubInput): { club: ClubFields } | { error: string; field: ClubField } {
  const code = input.code?.trim()
  const name = input.name?.trim()
  const address = input.address?.trim()
  const contactEmail = input.contactEmail?.trim() || null
  const description = input.description?.trim() || null

  if (!code) return { error: 'Club code is required.', field: 'club_code' }
  if (!name) return { error: 'Club name is required.', field: 'name' }
  if (!address) return { error: 'Address is required.', field: 'location' }
  // Required for new clubs: it places the club on the dashboard map.
  if (!input.district?.trim()) return { error: 'District is required.', field: 'district' }
  const district = normaliseDistrict(input.district)
  if (!district) return { error: 'Choose one of the 25 Sri Lanka districts or Maldives.', field: 'district' }
  const contact = validateClubContact(contactEmail, input.contactPhone)
  if ('error' in contact) return contact

  return {
    club: {
      name,
      club_code: code,
      location: address,
      district,
      description,
      contact_email: contact.contact_email,
      contact_phone: contact.contact_phone,
    },
  }
}

/**
 * The contact email and phone checks, shared by creating, editing (HMM-147)
 * and the CSV upload. Both are optional; the phone is normalised the same way
 * as user phone numbers (local numbers are Sri Lankan).
 */
export function validateClubContact(
  email: string | null | undefined,
  phoneInput: string | null | undefined,
): { contact_email: string | null; contact_phone: string | null } | { error: string; field: ClubField } {
  const contactEmail = email?.trim() || null
  if (contactEmail && !EMAIL_PATTERN.test(contactEmail)) {
    return { error: 'Enter a valid contact email, e.g. club@example.com.', field: 'contact_email' }
  }
  const phone = parsePhone(phoneInput)
  if (!phone.ok) return { error: phone.error, field: 'contact_phone' }
  return { contact_email: contactEmail, contact_phone: phone.value }
}

const sameText = (a: string | null, b: string) => a !== null && a.trim().toLowerCase() === b.trim().toLowerCase()

// Names and codes must be unique regardless of capitals ("CLB-007" and
// "clb-007" are the same club).
export function findClubConflict(club: Pick<ClubFields, 'name' | 'club_code'>, existing: ExistingClub[]): string | null {
  if (existing.some(c => sameText(c.club_code, club.club_code))) {
    return `Club code "${club.club_code}" is already taken. Please choose a unique code.`
  }
  if (existing.some(c => sameText(c.name, club.name))) {
    return 'A club with that name already exists.'
  }
  return null
}

// Backstop for a clash the check above couldn't see (e.g. two people saving
// at the same moment): the database's own unique indexes.
export function describeClubInsertError(error: { code?: string; message: string }, club: Pick<ClubFields, 'club_code'>): string {
  if (error.code === '23505') {
    return error.message.includes('club_code')
      ? `Club code "${club.club_code}" is already taken. Please choose a unique code.`
      : 'A club with that name already exists.'
  }
  return 'The club could not be saved. Please try again.'
}

// ---------------------------------------------------------------------------
// Bulk CSV upload
// ---------------------------------------------------------------------------

export const CLUB_CSV_COLUMNS = ['name', 'code', 'address', 'district', 'contact_email', 'contact_phone', 'description'] as const

// Shown as soon as a file is chosen, and checked again on the server. The
// header must match exactly; a trailing "problem" column (from the "Download
// failed rows" file) is allowed and ignored.
export function clubCsvHeaderError(header: string[]): string | null {
  const columns = header[header.length - 1] === PROBLEM_COLUMN ? header.slice(0, -1) : header
  const expected = CLUB_CSV_COLUMNS.join(',')
  return columns.join(',') === expected ? null : `The first row of the file must be exactly: ${expected}`
}

export type BulkClubDeps = {
  existingClubs: ExistingClub[]
  insertClub: (club: ClubFields) => Promise<{ id: string } | { error: string }>
  onCreated: (id: string, club: ClubFields) => Promise<void>
}

// intent 'check' validates every row and saves nothing; 'save' creates the
// rows that pass and skips the rest. With `lines` (one batch — see
// lib/bulk-upload.ts) only those rows are reported or saved; a check still
// reads the whole file so duplicates against earlier rows are caught.
export async function createClubsFromCsv(
  upload: CsvUpload,
  deps: BulkClubDeps,
  intent: BulkIntent,
  lines: Set<number> | null = null
): Promise<{ error: string } | { results: BulkRowResult[] }> {
  const headerError = clubCsvHeaderError(upload.header)
  if (headerError) return { error: headerError }

  const known = [...deps.existingClubs]
  const codesInFile = new Map<string, number>()
  const namesInFile = new Map<string, number>()
  const results: BulkRowResult[] = []

  for (const { line, cells } of upload.rows) {
    const inBatch = !lines || lines.has(line)
    if (intent === 'save' && !inBatch) continue
    const [name, code, address, district, contactEmail, contactPhone, description] = cells
    const fail = (error: string) => {
      if (inBatch) results.push({ row: line, label: name || '(no name)', status: 'failed', error })
    }

    if (cells.length > upload.header.length) {
      fail('This row has more columns than the header. Put quotes around any value that contains a comma.')
      continue
    }
    const checked = validateClubFields({ name, code, address, district, contactEmail, contactPhone, description })
    if ('error' in checked) { fail(checked.error); continue }
    const club = checked.club

    // Only the check points at the other row. When saving, an earlier row
    // with the same code or name has just been created, so the clash below
    // ("already taken") is the accurate reason, and it still makes sense in
    // the "failed rows" file, which won't contain that earlier row.
    if (intent === 'check') {
      const codeKey = club.club_code.toLowerCase()
      const nameKey = club.name.toLowerCase()
      if (codesInFile.has(codeKey)) { fail(`Same club code as row ${codesInFile.get(codeKey)} in this file.`); continue }
      if (namesInFile.has(nameKey)) { fail(`Same club name as row ${namesInFile.get(nameKey)} in this file.`); continue }
      codesInFile.set(codeKey, line)
      namesInFile.set(nameKey, line)
    }

    const conflict = findClubConflict(club, known)
    if (conflict) { fail(conflict); continue }

    if (intent === 'check') {
      if (inBatch) results.push({ row: line, label: club.name, status: 'ready' })
      continue
    }

    const inserted = await deps.insertClub(club)
    if ('error' in inserted) { fail(inserted.error); continue }

    known.push({ name: club.name, club_code: club.club_code })
    await deps.onCreated(inserted.id, club)
    results.push({ row: line, label: club.name, status: 'created' })
  }

  return { results }
}

/** Which form field a uniqueness message from findClubConflict/describeClubInsertError is about. */
export function clubConflictField(message: string): ClubField | null {
  if (message.startsWith('Club code')) return 'club_code'
  if (message.startsWith('A club with that name')) return 'name'
  return null
}
