import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DUPLICATE_CERTIFICATE_INDEX, describeCertError, isDuplicateCertificate, validateAward } from '@/lib/certificates'
import type { CertificationTypeRow } from '@/lib/certification-types'

// HMM-639: the same certificate (person, type, date achieved) can't be saved
// twice. The database's unique index refuses it; the app shows the form's own
// message for it.
const SQL = readFileSync('supabase/migrations/20261230000031_certificate_unique.sql', 'utf8')
const code = SQL.split('\n').filter(l => !l.trim().startsWith('--')).join('\n')
const DUP = { code: '23505', message: `duplicate key value violates unique constraint "${DUPLICATE_CERTIFICATE_INDEX}"` }

describe('the migration', () => {
  it('lists existing duplicates first, in a comment only', () => {
    expect(SQL.indexOf('-- Before applying')).toBeLessThan(SQL.indexOf('DO $$'))
    expect(SQL).toMatch(/--\s+GROUP BY holder_id, type_id, achieved_on\n--\s+HAVING count\(\*\) > 1/)
  })

  it('creates the unique index on person, type and date, leaving out removed certificates', () => {
    expect(code).toMatch(new RegExp(`CREATE UNIQUE INDEX IF NOT EXISTS ${DUPLICATE_CERTIFICATE_INDEX}\\s+ON public\\.certificates \\(holder_id, type_id, achieved_on\\)\\s+WHERE removed_at IS NULL;`))
  })

  it('only when there are no duplicates', () => {
    const check = code.indexOf('IF v_duplicates > 0 THEN')
    expect(check).toBeGreaterThan(-1)
    expect(code.indexOf('CREATE UNIQUE INDEX')).toBeGreaterThan(code.indexOf('ELSE', check))
    expect(code).toMatch(/SELECT 1 FROM public\.certificates\s+WHERE removed_at IS NULL\s+GROUP BY holder_id, type_id, achieved_on\s+HAVING count\(\*\) > 1/)
  })
})

describe('the duplicate message', () => {
  const type = { id: 't', name: 'ZZ Course', status: 'active', offered_from: '2020-01-01', offered_until: null } as unknown as CertificationTypeRow

  it('a duplicate refused by the database gets the form’s message for the same date', () => {
    const form = validateAward({ achievedOn: '2025-06-01', format: 'physical' }, type, '2026-12-29', '2025-06-01')
    expect(form).toBeTruthy()
    expect(describeCertError(DUP, '2025-06-01')).toBe(form)
  })

  it('recognises the index by name, in the message or the details', () => {
    expect(isDuplicateCertificate(DUP)).toBe(true)
    expect(isDuplicateCertificate({ code: '23505', message: 'duplicate key', details: `Key exists (${DUPLICATE_CERTIFICATE_INDEX})` })).toBe(true)
  })

  it('other unique refusals keep their message', () => {
    const numberClash = { code: '23505', message: 'duplicate key value violates unique constraint "certificates_certificate_number_key"' }
    expect(isDuplicateCertificate(numberClash)).toBe(false)
    expect(describeCertError(numberClash, '2025-06-01')).toBe('That certificate already exists.')
    expect(isDuplicateCertificate({ code: '23514', message: DUPLICATE_CERTIFICATE_INDEX })).toBe(false)
    expect(isDuplicateCertificate(null)).toBe(false)
  })

  it('without the date (edit, restore) the general message stays', () => {
    expect(describeCertError(DUP)).toBe('That certificate already exists.')
  })
})
