// Champion Certifications, Types tab (Champion redesign 8): the figures, worked
// out from the club figures the Champion dashboard already loads. No reads here.
//
// Who is counted: every active Gatekeeper and Champion of the Champion's club,
// the same people as the dashboard's "Certification health" and Certifications
// card (loadCertificationFigures in components/certifications/
// certification-figures-card.tsx), so the two pages show the same numbers.
//
// The counting rules are the dashboard's own (lib/cert-summary.ts):
//  - holders of a type: current certificates of that type, any status (valid,
//    expiring soon or expired), as the dashboard's Certifications card;
//  - certified: people with at least one valid or expiring-soon certificate, as
//    the dashboard's "Certification health".
import type { TypeFigures } from '@/lib/cert-summary'
import { percentOf } from '@/lib/champion/dashboard'
import type { CertificationTypeRow } from '@/lib/certification-types'

export type ClubTypeFigures = {
  /** Holders per certification type id. */
  holders: Record<string, number>
  /** People with a valid or expiring-soon certificate. */
  certified: number
  /** People counted (the club's active Gatekeepers and Champions). */
  people: number
  /** certified as a whole-number share of people (0 when nobody is counted). */
  pct: number
}

/** The Types tab's figures from the dashboard's club figures. */
export function clubTypeFigures(f: { people: string[]; perType: Pick<TypeFigures, 'typeId' | 'holders'>[]; certified: number }): ClubTypeFigures {
  return {
    holders: Object.fromEntries(f.perType.map(t => [t.typeId, t.holders])),
    certified: f.certified,
    people: f.people.length,
    pct: percentOf(f.certified, f.people.length),
  }
}

/** For the "Certification types" figure: types not retired, and retired. */
export function typeCounts(types: Pick<CertificationTypeRow, 'status'>[]): { inUse: number; retired: number } {
  const retired = types.filter(t => t.status === 'retired').length
  return { inUse: types.length - retired, retired }
}
