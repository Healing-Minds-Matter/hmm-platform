import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CurrentCert } from '@/lib/cert-summary'
import { rosterCertStatus } from '@/lib/roster-cert-status'

const cert = (status: CurrentCert['status'], expires_on: string | null, type = 't1'): CurrentCert =>
  ({ id: `g-${type}-${status}`, holder_id: 'g', type_id: type, status, achieved_on: '2025-01-01', expires_on })

describe('rosterCertStatus (HMM-465)', () => {
  it('shows each status with how many certifications the person holds', () => {
    expect(rosterCertStatus(true, [cert('valid', '2027-03-15')]))
      .toEqual({ tone: 'ok', text: 'Certified · 1 certification', detail: 'Valid until Mar 2027' })
    expect(rosterCertStatus(true, [cert('expiring_soon', '2027-02-03'), cert('expiring_soon', '2027-01-20', 't2')]))
      .toEqual({ tone: 'warn', text: 'Expiring soon · 2 certifications', detail: 'Expires 3 Feb' })
    expect(rosterCertStatus(true, [cert('expired', '2026-01-01')]))
      .toEqual({ tone: 'err', text: 'Expired · 1 certification', detail: null })
  })

  it('a valid certificate outranks an expiring or expired one, of any type', () => {
    expect(rosterCertStatus(true, [cert('expired', '2026-01-01'), cert('expiring_soon', '2027-01-10', 't2'), cert('valid', null, 't3')]))
      .toEqual({ tone: 'ok', text: 'Certified · 3 certifications', detail: 'Valid, no expiry' })
    expect(rosterCertStatus(true, [cert('expired', '2026-01-01'), cert('expiring_soon', '2027-01-10', 't2')]).text)
      .toBe('Expiring soon · 2 certifications')
  })

  it('covers people with no certificates and inactive people', () => {
    expect(rosterCertStatus(true, undefined)).toEqual({ tone: 'none', text: 'Not certified', detail: null })
    expect(rosterCertStatus(true, [])).toEqual({ tone: 'none', text: 'Not certified', detail: null })
    expect(rosterCertStatus(false, [cert('valid', '2027-03-15')])).toEqual({ tone: 'off', text: '—', detail: null })
  })

  it('never names a certification type', () => {
    for (const s of ['valid', 'expiring_soon', 'expired'] as const) {
      const r = rosterCertStatus(true, [cert(s, '2027-03-15', 'qpr')])
      expect(`${r.text} ${r.detail ?? ''}`).not.toMatch(/qpr/i)
    }
  })
})

// The Gatekeepers list on the Champion and Club pages must load and show each
// Gatekeeper's phone (HMM-465).
describe('Gatekeepers list shows phone', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

  it.each([
    'app/(dashboard)/super-admin/champions/[id]/page.tsx',
    'app/(dashboard)/super-admin/clubs/[id]/page.tsx',
  ])('%s selects phone for the gatekeeper roster', p => {
    const src = read(p)
    const rosterQuery = src.match(/select\('([^']*)'\)\.eq\('club_id', \w+\)\.eq\('role', 'gatekeeper'\)/)
    expect(rosterQuery?.[1].split(',').map(s => s.trim())).toContain('phone')
  })

  it('RosterTable renders the phone and the per-person status', () => {
    const src = read('components/hmm/club-page-parts.tsx')
    expect(src).toMatch(/export type Gk = \{[^}]*phone: string \| null/)
    expect(src).toContain('g.phone')
    expect(src).toContain('rosterCertStatus(')
  })
})

// Tailwind v4: focus:outline-none sets the outline style to none, so the
// focus-visible ring needs its own outline-solid to show (WCAG 2.4.7).
describe('Gatekeepers list keyboard focus', () => {
  it('the Gatekeeper name link shows a focus ring', () => {
    const src = readFileSync(join(process.cwd(), 'components/hmm/club-page-parts.tsx'), 'utf8')
    const link = src.match(/<Link href=\{`\/super-admin\/gatekeepers\/\$\{g\.id\}`\}[^>]*className="([^"]*)"/)
    expect(link?.[1]).toContain('focus-visible:outline-solid')
  })
})

describe('Gatekeepers list WCAG AA follow-ups', () => {
  const src = readFileSync(join(process.cwd(), 'components/hmm/club-page-parts.tsx'), 'utf8')

  it('the pager links show a focus ring', () => {
    const pager = src.slice(src.indexOf('export function Pager'), src.indexOf('export function PanelSection'))
    expect(pager).toContain('focus-visible:outline-solid')
  })

  it('light-mode badge text is dark enough on its tinted pill; dark mode keeps the theme colours', () => {
    const badge = src.slice(src.indexOf('const BADGE'), src.indexOf('export const btn'))
    expect(badge).toContain("ok: 'bg-hmm-ok-soft text-[#166534] [.hmm-dark_&]:text-hmm-ok'")
    expect(badge).toContain("err: 'bg-hmm-err-soft text-[#9a3412] [.hmm-dark_&]:text-hmm-err'")
  })
})
