// Champion Certifications, Types tab (Champion redesign 8): the figures, worked
// out from rows the Champion can read with their own access. No reads here.
//
// Who is counted: the people the Champion's own access rules show them — their
// club's active Gatekeepers, and themselves. Not the club's other Champions
// (their rows aren't readable), so in a club with more than one Champion these
// figures are lower than the dashboard's ("Includes Champions"), which reads the
// whole club on the server. The page says who is counted.
//
// The counting rules are the dashboard's own (lib/cert-summary.ts):
//  - holders of a type: current certificates of that type, any status (valid,
//    expiring soon or expired), as the dashboard's Certifications card;
//  - certified: people with at least one valid or expiring-soon certificate, as
//    the dashboard's "Certification health".
import { byHolder, certificationFigures, certifiedFigures, type CurrentCert } from '@/lib/cert-summary'
import { percentOf } from '@/lib/champion/dashboard'
import type { CertificationTypeRow } from '@/lib/certification-types'

export type ClubTypeFigures = {
  /** Holders per certification type id. */
  holders: Record<string, number>
  /** People with a valid or expiring-soon certificate. */
  certified: number
  /** People counted (active Gatekeepers, and the Champion). */
  people: number
  /** certified as a whole-number share of people (0 when nobody is counted). */
  pct: number
}

/** `people`: the ids counted; `certs`: their current, not-removed certificates. */
export function clubTypeFigures(people: string[], certs: CurrentCert[]): ClubTypeFigures {
  const { perType } = certificationFigures(certs, people)
  const { certified } = certifiedFigures(byHolder(certs), people)
  return {
    holders: Object.fromEntries(perType.map(f => [f.typeId, f.holders])),
    certified,
    people: people.length,
    pct: percentOf(certified, people.length),
  }
}

/** For the "Certification types" figure: types not retired, and retired. */
export function typeCounts(types: Pick<CertificationTypeRow, 'status'>[]): { inUse: number; retired: number } {
  const retired = types.filter(t => t.status === 'retired').length
  return { inUse: types.length - retired, retired }
}
