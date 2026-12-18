import { formatCertDate } from '@/lib/certification-types'
import { isoToOrgDateTime } from '@/lib/org-date'

/**
 * HMM-509: the date of a review decision, in the organisation's time zone,
 * as the old Reviews list showed it: " on 12 Dec 2026", or nothing when the
 * row has no review time.
 */
export function decidedOn(reviewedAt: string | null | undefined): string {
  return reviewedAt ? ` on ${formatCertDate(isoToOrgDateTime(reviewedAt).date)}` : ''
}
