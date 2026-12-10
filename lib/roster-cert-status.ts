// Per-person certification status on the club / champion Gatekeepers list
// (HMM-465). Wording follows the current portal's status line: "Certified · 1
// certification", "Expiring soon · 2 certifications", "Expired · 1
// certification". Every certification type counts the same; none is named.

import { personCertStatus, type CurrentCert } from '@/lib/cert-summary'
import { rosterBadge, type RosterBadge } from '@/lib/club-page'

export type RosterCertStatus = {
  tone: RosterBadge['tone']
  /** The status, with how many current certificates the person holds. */
  text: string
  /** The date that matters, e.g. "Valid until Mar 2027" or "Expires 3 Feb"; null when there is none. */
  detail: string | null
}

export function rosterCertStatus(isActive: boolean, certs: CurrentCert[] | undefined): RosterCertStatus {
  const status = personCertStatus(isActive, certs)
  if (status === 'inactive') return { tone: 'off', text: '—', detail: null }
  if (status === 'none') return { tone: 'none', text: 'Not certified', detail: null }
  const n = certs!.length
  const count = `${n} certification${n === 1 ? '' : 's'}`
  if (status === 'expired') return { tone: 'err', text: `Expired · ${count}`, detail: null }
  const badge = rosterBadge(isActive, certs)
  if (status === 'certified') return { tone: 'ok', text: `Certified · ${count}`, detail: badge.text === 'Valid' ? null : badge.text }
  return { tone: 'warn', text: `Expiring soon · ${count}`, detail: badge.text === 'Expiring soon' ? null : badge.text }
}
