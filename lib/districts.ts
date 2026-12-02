// Where a club is, for the dashboard map (portal redesign, Dec 2026): one of
// Sri Lanka's 25 districts, or the Maldives. Grouped by province in the same
// order as the redesign's map. The database only accepts these exact names
// (CHECK on clubs.district, migration 20261201000000_club_district.sql);
// lib/districts.test.ts checks the two lists match.

export const MALDIVES = 'Maldives'

export const DISTRICTS_BY_PROVINCE: readonly { province: string; districts: readonly string[] }[] = [
  { province: 'Western', districts: ['Colombo', 'Gampaha', 'Kalutara'] },
  { province: 'Central', districts: ['Kandy', 'Matale', 'Nuwara Eliya'] },
  { province: 'Southern', districts: ['Galle', 'Matara', 'Hambantota'] },
  { province: 'Northern', districts: ['Jaffna', 'Kilinochchi', 'Mannar', 'Vavuniya', 'Mullaitivu'] },
  { province: 'Eastern', districts: ['Batticaloa', 'Ampara', 'Trincomalee'] },
  { province: 'North Western', districts: ['Kurunegala', 'Puttalam'] },
  { province: 'North Central', districts: ['Anuradhapura', 'Polonnaruwa'] },
  { province: 'Uva', districts: ['Badulla', 'Monaragala'] },
  { province: 'Sabaragamuwa', districts: ['Ratnapura', 'Kegalle'] },
]

export const SRI_LANKA_DISTRICTS: readonly string[] = DISTRICTS_BY_PROVINCE.flatMap(p => p.districts)

/** Every value clubs.district accepts. */
export const CLUB_DISTRICTS: readonly string[] = [...SRI_LANKA_DISTRICTS, MALDIVES]

/**
 * The stored spelling of a district typed in any case (a CSV cell, a form
 * value), or null when it isn't one of CLUB_DISTRICTS.
 */
export function normaliseDistrict(value: string | null | undefined): string | null {
  const key = value?.trim().toLowerCase()
  if (!key) return null
  return CLUB_DISTRICTS.find(d => d.toLowerCase() === key) ?? null
}

/** The province a Sri Lanka district is in, or null (Maldives, unknown). */
export function provinceOf(district: string | null | undefined): string | null {
  const d = normaliseDistrict(district)
  return DISTRICTS_BY_PROVINCE.find(p => p.districts.includes(d ?? ''))?.province ?? null
}
