import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// HMM-624: the database refuses a delegation outside one club and one role.
// The trigger is SQL, so this checks the migration itself.
const SQL = readFileSync('supabase/migrations/20261230000010_delegation_same_club_same_role.sql', 'utf8')
const code = SQL.split('\n').filter(l => !l.trimStart().startsWith('--')).join('\n')
const body = code.slice(code.indexOf('CREATE OR REPLACE FUNCTION public.enforce_delegation_same_club_same_role()'), code.indexOf('$$;'))

describe('delegation same club, same role migration (HMM-624)', () => {
  it('is a SECURITY DEFINER function with a fixed search_path', () => {
    expect(body).toMatch(/SECURITY DEFINER SET search_path = public/)
    expect(code).toMatch(/REVOKE ALL ON FUNCTION public\.enforce_delegation_same_club_same_role\(\) FROM PUBLIC, anon, authenticated/)
  })

  it('runs before a delegation is created or its people change, never on ending one', () => {
    expect(code).toMatch(/BEFORE INSERT OR UPDATE OF delegator_id, delegate_id ON public\.role_delegations/)
    expect(code).toMatch(/FOR EACH ROW EXECUTE FUNCTION public\.enforce_delegation_same_club_same_role\(\)/)
    expect(code).not.toMatch(/ended_early_at|ended_reason/)
  })

  it('leaves existing rows alone: no CHECK constraint and no data change', () => {
    expect(code).not.toMatch(/ADD CONSTRAINT|CHECK\s*\(/i)
    expect(code).not.toMatch(/^\s*(UPDATE|DELETE|INSERT)\b/im)
  })

  it('a Super Admin only by another active Super Admin', () => {
    const sa = body.slice(body.indexOf("IF v_delegator.role = 'super_admin'"))
    expect(sa).toMatch(/v_delegate\.role IS DISTINCT FROM 'super_admin' OR v_delegate\.is_active IS NOT TRUE/)
  })

  it('anyone else only by an active person with the same role in the same club', () => {
    expect(body).toMatch(/v_delegate\.role IS DISTINCT FROM v_delegator\.role/)
    expect(body).toMatch(/v_delegator\.club_id IS NULL/)
    expect(body).toMatch(/v_delegate\.club_id IS DISTINCT FROM v_delegator\.club_id/)
  })

  it('refuses with check_violation, which the action shows on the covering-person field', () => {
    expect(body).toMatch(/ERRCODE = '23514'/)
  })

  it('includes the hand-run query for active delegations that break the rule, commented out', () => {
    const tail = SQL.slice(SQL.indexOf('-- To run by hand'))
    expect(tail).toMatch(/^-- SELECT rd\.id/m)
    expect(tail).toMatch(/^--\s+WHERE rd\.ended_early_at IS NULL/m)
    expect(tail.split('\n').filter(l => l.trim()).every(l => l.trimStart().startsWith('--'))).toBe(true)
  })
})
