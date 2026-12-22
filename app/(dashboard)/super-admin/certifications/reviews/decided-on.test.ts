import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatCertDate } from '@/lib/certification-types'
import { isoToOrgDateTime } from '@/lib/org-date'
import { decidedOn } from './decided-on'

describe('decidedOn (HMM-509)', () => {
  it('gives " on <org date>" for a review time', () => {
    const iso = '2026-12-12T03:00:00.000Z'
    expect(decidedOn(iso)).toBe(` on ${formatCertDate(isoToOrgDateTime(iso).date)}`)
    expect(decidedOn(iso)).toMatch(/^ on .*2026$/)
  })

  it('uses the organisation day, not the UTC day, just after midnight', () => {
    // 20:00 UTC on 11 Dec is already 12 Dec in Sri Lanka (UTC+5:30).
    expect(decidedOn('2026-12-11T20:00:00.000Z')).toBe(decidedOn('2026-12-12T03:00:00.000Z'))
  })

  it('gives nothing when there is no review time', () => {
    expect(decidedOn(null)).toBe('')
    expect(decidedOn(undefined)).toBe('')
  })
})

describe('Reviews table shows the decision (HMM-509)', () => {
  const src = readFileSync(join(__dirname, 'reviews-table.tsx'), 'utf8')
  it('shows who and when for verified and dismissed rows', () => {
    expect(src).toContain('Verified by {r.reviewer ?? \'a reviewer\'}{decidedOn(r.reviewed_at)}')
    expect(src).toContain('Dismissed by {r.reviewer ?? \'a reviewer\'}{decidedOn(r.reviewed_at)}')
  })
  it('shows the dismissal explanation as text, not only as a tooltip', () => {
    expect(src).toContain('[r.removed_reason_category, r.removed_reason].filter(Boolean).join(\': \')')
    expect(src).not.toContain('title={r.removed_reason')
  })
})
