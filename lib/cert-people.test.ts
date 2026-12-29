import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { certificationFigures, certifiedFigures, type CurrentCert } from '@/lib/cert-summary'
import { certPeopleHref, certPeopleIds, parseCertPeopleFilter } from '@/lib/cert-people'

const T1 = '11111111-1111-4111-8111-111111111111'
const T2 = '22222222-2222-4222-8222-222222222222'
const c = (holder: string, type: string, status: CurrentCert['status']): CurrentCert =>
  ({ id: `${holder}-${type}`, holder_id: holder, type_id: type, status, achieved_on: '2026-01-01', expires_on: null })

const rows = [c('a', T1, 'valid'), c('b', T1, 'expiring_soon'), c('c', T1, 'expired'), c('c', T2, 'valid'), c('out', T1, 'valid')]
const people = ['a', 'b', 'c', 'd']
const byHolder = new Map<string, CurrentCert[]>()
for (const r of rows) byHolder.set(r.holder_id, [...(byHolder.get(r.holder_id) ?? []), r])

describe('HMM-127: the list behind each dashboard number', () => {
  it('has exactly as many people as the card shows', () => {
    const { perType, withoutCertifications } = certificationFigures(rows, people)
    const t1 = perType.find(f => f.typeId === T1)!
    expect(certPeopleIds({ kind: 'type', type: T1, status: 'valid' }, people, byHolder)).toHaveLength(t1.valid)
    expect(certPeopleIds({ kind: 'type', type: T1, status: 'expiring_soon' }, people, byHolder)).toHaveLength(t1.expiringSoon)
    expect(certPeopleIds({ kind: 'type', type: T1, status: 'expired' }, people, byHolder)).toHaveLength(t1.expired)
    expect(certPeopleIds({ kind: 'type', type: T1, status: '' }, people, byHolder)).toHaveLength(t1.holders)
    expect(certPeopleIds({ kind: 'none' }, people, byHolder)).toEqual(['d'])
    expect(certPeopleIds({ kind: 'none' }, people, byHolder)).toHaveLength(withoutCertifications)
    expect(certPeopleIds({ kind: 'current' }, people, byHolder)).toHaveLength(certifiedFigures(byHolder, people).certified)
  })

  it('leaves out people outside the card (inactive or in paused clubs)', () => {
    expect(certPeopleIds({ kind: 'type', type: T1, status: 'valid' }, people, byHolder)).toEqual(['a'])
  })

  it('reads only known filters from the address', () => {
    expect(parseCertPeopleFilter({ type: T1, status: 'valid' })).toEqual({ kind: 'type', type: T1, status: 'valid' })
    expect(parseCertPeopleFilter({ type: T1 })).toEqual({ kind: 'type', type: T1, status: '' })
    expect(parseCertPeopleFilter({ type: 'none' })).toEqual({ kind: 'none' })
    expect(parseCertPeopleFilter({ type: 'any', status: 'current' })).toEqual({ kind: 'current' })
    expect(parseCertPeopleFilter({ type: 'any' })).toBeNull()
    expect(parseCertPeopleFilter({ type: 'not-a-uuid' })).toBeNull()
    expect(parseCertPeopleFilter({ type: T1, status: 'bogus' })).toBeNull()
  })

  it('builds the links the card uses', () => {
    expect(certPeopleHref({ kind: 'type', type: T1, status: 'expired' })).toBe(`/super-admin/certified-people?type=${T1}&status=expired`)
    expect(certPeopleHref({ kind: 'type', type: T1, status: '' })).toBe(`/super-admin/certified-people?type=${T1}`)
    expect(certPeopleHref({ kind: 'none' })).toBe('/super-admin/certified-people?type=none')
  })
})

describe('HMM-127: the dashboard card links each number', () => {
  const card = readFileSync(join(process.cwd(), 'components/dashboard/cert-types-card.tsx'), 'utf8')
  it('links valid, expiring soon, expired and holders for each type, and both totals', () => {
    for (const s of ["status: 'valid'", "status: 'expiring_soon'", "status: 'expired'", "status: ''", "{ kind: 'current' }", "{ kind: 'none' }"]) {
      expect(card).toContain(s)
    }
    expect(card).toMatch(/href=\{certPeopleHref\(f\)\}/)
    expect(card).toMatch(/aria-label=\{`\$\{v\.toLocaleString\(\)\} \$\{label\}: view the people`\}/)
  })
})
