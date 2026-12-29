import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// HMM-619: a certificate number comes only from the numbering sequence.
// The rule is SQL, so this checks the migration's trigger function.
const SQL = readFileSync('supabase/migrations/20261230000000_certificate_number_never_set_directly.sql', 'utf8')
const update = SQL.slice(SQL.indexOf('-- UPDATE'))

describe('certificate number never set directly (HMM-619)', () => {
  it('refuses any change to the number on update, also while it is empty', () => {
    expect(update).toMatch(/IF NEW\.certificate_number IS DISTINCT FROM OLD\.certificate_number THEN\s+RAISE EXCEPTION 'A certificate number never changes\.'/)
    expect(update).not.toMatch(/OLD\.certificate_number IS NOT NULL THEN/)
  })

  it('still numbers a certificate from the sequence when a design is chosen', () => {
    const check = update.indexOf("'A certificate number never changes.'")
    const assign = update.indexOf('NEW.certificate_number := public.next_certificate_number(')
    expect(assign).toBeGreaterThan(check)
  })

  it('still clears a number sent on insert by anyone but the system', () => {
    expect(SQL).toMatch(/IF NOT v_system THEN\s+NEW\.added_by := auth\.uid\(\); NEW\.migrated := false; NEW\.certificate_number := NULL;/)
  })
})
