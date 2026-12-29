// Champion dashboard figures worked out from numbers the page already has
// (actions/champion-dashboard.ts and loadCertificationFigures). No reads here.

/** Whole-number share of `total`, 0 when there is nothing to share. */
export function percentOf(n: number, total: number): number {
  return total > 0 ? Math.round((n / total) * 100) : 0
}

export type CertificationHealth = {
  /** Share of `total` with a current certificate, or null when nobody is counted. */
  certifiedPct: number | null
  valid: number
  expiringSoon: number
  expired: number
  none: number
  total: number
}

/**
 * "Certification health": every active Gatekeeper and Champion of the club in
 * exactly one group, from loadCertificationFigures:
 *  - certified: at least one current certificate (valid or expiring soon),
 *    split into valid (at least one valid) and expiringSoon (all expiring soon);
 *  - none: no certificates at all;
 *  - expired: everyone else (only expired certificates, or ones stopped when
 *    their type was retired).
 */
export function certificationHealth(f: { total: number; certified: number; expiringSoon: number; withoutCertifications: number }): CertificationHealth {
  const expired = Math.max(0, f.total - f.certified - f.withoutCertifications)
  return {
    certifiedPct: f.total > 0 ? percentOf(f.certified, f.total) : null,
    valid: f.certified - f.expiringSoon,
    expiringSoon: f.expiringSoon,
    expired,
    none: f.withoutCertifications,
    total: f.total,
  }
}

/** Day of the month as the design shows it on a date tile: "05". */
export function dayTile(day: number): string {
  return String(day).padStart(2, '0')
}

/** One row of club_sign_in_status() (HMM-633): an active Gatekeeper's sign-in facts. */
export type ClubSignInStatus = { member_id: string; member_role: string; last_sign_in_at: string | null; has_signed_in: boolean }

/**
 * "Added but not yet logged in": the Gatekeepers the club's sign-in status
 * doesn't show as ever signed in, in their own order.
 */
export function notLoggedIn<T extends { id: string }>(gatekeepers: T[], signIns: ClubSignInStatus[]): T[] {
  const signedIn = new Set(signIns.filter(s => s.has_signed_in).map(s => s.member_id))
  return gatekeepers.filter(g => !signedIn.has(g.id))
}
