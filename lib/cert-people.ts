import { listStatusOf, personCertStatus, type CurrentCert, type ListStatus } from '@/lib/cert-summary'

// HMM-127 (Story 10.12 / Dashboard Sc02): the people behind a number on the
// Super Admin dashboard's "Certifications by type" card. Uses the same people
// and the same rules as the card (certificationFigures / certifiedFigures in
// lib/cert-summary.ts), so the list always has exactly that many people.

export const CERT_PEOPLE_PATH = '/super-admin/certified-people'

/**
 * type: a certification type id, 'any' (with status 'current': holds a valid
 * or expiring-soon certificate of any type) or 'none' (holds none).
 * status: '' (every holder of the type) or valid / expiring_soon / expired.
 */
export type CertPeopleFilter =
  | { kind: 'type'; type: string; status: ListStatus | '' }
  | { kind: 'current' }
  | { kind: 'none' }

const STATUSES: (ListStatus | '')[] = ['', 'valid', 'expiring_soon', 'expired']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function parseCertPeopleFilter(raw: { type?: string; status?: string }): CertPeopleFilter | null {
  const type = (raw.type ?? '').trim()
  const status = (raw.status ?? '').trim()
  if (type === 'none') return { kind: 'none' }
  if (type === 'any') return status === 'current' ? { kind: 'current' } : null
  if (!UUID.test(type)) return null
  return STATUSES.includes(status as ListStatus | '') ? { kind: 'type', type, status: status as ListStatus | '' } : null
}

export function certPeopleHref(f: CertPeopleFilter): string {
  const usp = new URLSearchParams(f.kind === 'none' ? { type: 'none' } : f.kind === 'current' ? { type: 'any', status: 'current' } : { type: f.type })
  if (f.kind === 'type' && f.status) usp.set('status', f.status)
  return `${CERT_PEOPLE_PATH}?${usp}`
}

/** The ids, of `people`, that make up the number this filter stands for. */
export function certPeopleIds(f: CertPeopleFilter, people: string[], byHolder: Map<string, CurrentCert[]>): string[] {
  return people.filter(id => {
    const certs = byHolder.get(id) ?? []
    if (f.kind === 'none') return certs.length === 0
    if (f.kind === 'current') {
      const s = personCertStatus(true, certs)
      return s === 'certified' || s === 'expiring_soon'
    }
    const ofType = certs.filter(c => c.type_id === f.type)
    if (!ofType.length) return false
    return !f.status || ofType.some(c => listStatusOf(c.status) === f.status)
  })
}
