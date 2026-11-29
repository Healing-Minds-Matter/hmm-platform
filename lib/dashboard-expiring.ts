// Super Admin dashboard: "Certifications expiring" list (portal redesign, Nov
// 2026). Certificates whose status is expiring soon (within 90 days, Story
// 10.0), soonest first. Pure, so it's tested; the server part reads the rows.

export type ExpiringRow = { holder_id: string; type_id: string; expires_on: string }
export type Person = { id: string; full_name: string; role: 'champion' | 'gatekeeper'; club_id: string | null }

export type ExpiringItem = {
  holderId: string
  name: string
  role: 'champion' | 'gatekeeper'
  typeName: string
  clubName: string
  expiresOn: string
  daysLeft: number
}

/** Whole days from `today` to `date` (both YYYY-MM-DD calendar dates). */
export function daysBetween(today: string, date: string): number {
  const [y1, m1, d1] = today.split('-').map(Number)
  const [y2, m2, d2] = date.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

export function daysLeftText(days: number): string {
  if (days <= 0) return 'Expires today'
  return days === 1 ? '1 day left' : `${days} days left`
}

/** Expiring certificates held by the given people (others are skipped), soonest first, then by name. */
export function expiringList(
  rows: ExpiringRow[],
  people: Person[],
  typeNames: Map<string, string>,
  clubNames: Map<string, string>,
  today: string,
): ExpiringItem[] {
  const byId = new Map(people.map(p => [p.id, p]))
  const items: ExpiringItem[] = []
  for (const r of rows) {
    const p = byId.get(r.holder_id)
    if (!p) continue
    items.push({
      holderId: p.id,
      name: p.full_name,
      role: p.role,
      typeName: typeNames.get(r.type_id) ?? 'Unknown type',
      clubName: (p.club_id && clubNames.get(p.club_id)) || '',
      expiresOn: r.expires_on,
      daysLeft: daysBetween(today, r.expires_on),
    })
  }
  return items.sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name))
}
