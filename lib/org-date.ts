// HMM runs on Sri Lanka time (Asia/Colombo, UTC+05:30 all year — no daylight
// saving). The live site's server runs on UTC and users' browsers on local
// time, so anything shown or compared as a calendar date or clock time must
// name the time zone explicitly rather than rely on whichever machine runs it.

export const ORG_TIME_ZONE = 'Asia/Colombo'
const ORG_OFFSET = '+05:30'
const ORG_OFFSET_MS = (5 * 60 + 30) * 60 * 1000

// Today's date in Sri Lanka, as YYYY-MM-DD (the form a date input uses).
// Between midnight and 05:30 in Sri Lanka a server-UTC "today" would still
// be yesterday. Used for certification and resource publication dates.
export function todayDateString(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ORG_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/**
 * HMM-173: 00:00 Sri Lanka time on the 1st of a month, `offset` months from
 * this one (0 = this month, -1 = last month), as a Date.
 */
export function orgMonthStart(offset: number, now: Date = new Date()): Date {
  const [y, m] = todayDateString(now).split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + offset, 1))
  return new Date(orgDayStartIso(d.toISOString().slice(0, 10))!)
}

/** HMM-173: this month in Sri Lanka, 1–12. */
export function orgMonthNumber(now: Date = new Date()): number {
  return Number(todayDateString(now).slice(5, 7))
}

/**
 * HMM-173: the last `count` calendar months in Sri Lanka time, oldest first,
 * ending with this month. Each runs from 00:00 Sri Lanka time on the 1st to
 * 00:00 on the next month's 1st (as ISO moments for created_at >= start and
 * < end). A server on UTC would otherwise start "this month" at 05:30.
 */
export function orgMonthRanges(count: number, now: Date = new Date()): { month: string; label: string; startIso: string; endIso: string }[] {
  const [y, m] = todayDateString(now).split('-').map(Number)
  const ym = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  const out = []
  for (let i = count - 1; i >= 0; i--) {
    const start = new Date(Date.UTC(y, m - 1 - i, 1))
    const end = new Date(Date.UTC(y, m - i, 1))
    out.push({
      month: ym(start),
      label: start.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
      startIso: orgDayStartIso(`${ym(start)}-01`)!,
      endIso: orgDayStartIso(`${ym(end)}-01`)!,
    })
  }
  return out
}

// ── Event date/times ─────────────────────────────────────────────────────────
// Event times are stored as real moments in time (timestamptz). A date and
// time typed into a form mean Sri Lanka time; screens show them in Sri Lanka
// time too.

// Form date (YYYY-MM-DD) + time (HH:MM), meant as Sri Lanka time → ISO string
// for the database.
export function orgDateTimeToIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00${ORG_OFFSET}`).toISOString()
}

// Fix M: a whole-day period picked with date inputs (YYYY-MM-DD), e.g. a
// role delegation. The start date begins at 00:00 Sri Lanka time and the end
// date runs to 23:59:59 Sri Lanka time, so the last day counts in full.
// Returns null for anything that isn't a real YYYY-MM-DD date.
export function orgDayStartIso(date: string): string | null {
  return isDateString(date) ? new Date(`${date}T00:00:00${ORG_OFFSET}`).toISOString() : null
}

export function orgDayEndIso(date: string): string | null {
  return isDateString(date) ? new Date(`${date}T23:59:59${ORG_OFFSET}`).toISOString() : null
}

function isDateString(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const d = new Date(`${date}T00:00:00Z`)
  // Rejects dates that roll over, such as 2030-02-30.
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date
}

// A stored moment → the Sri Lanka date and time, in the forms a date input
// (YYYY-MM-DD) and time input (HH:MM) use — e.g. to pre-fill an edit form.
export function isoToOrgDateTime(iso: string): { date: string; time: string } {
  const wall = toOrgWallClock(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    date: `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(wall.getUTCDate())}`,
    time: `${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}`,
  }
}

// The calendar works with "wall-clock" Dates: Date objects whose UTC fields
// (getUTCDate, getUTCHours, …) read as the Sri Lanka date/time. That lets
// the existing UTC-based grid maths (date-grid.ts) place events on the
// right Sri Lanka day without depending on the machine's time zone.
export function toOrgWallClock(input: string | Date): Date {
  return new Date(new Date(input).getTime() + ORG_OFFSET_MS)
}

// The inverse: a wall-clock Date (e.g. a calendar grid day at 00:00) → the
// real moment, for database range queries.
export function fromOrgWallClock(wallClock: Date): Date {
  return new Date(wallClock.getTime() - ORG_OFFSET_MS)
}

// Formatting a stored moment in Sri Lanka time. Same options as
// toLocaleDateString / toLocaleTimeString.
export function formatOrgDate(input: string | Date, options: Intl.DateTimeFormatOptions, locale = 'en-AU'): string {
  return new Date(input).toLocaleDateString(locale, { ...options, timeZone: ORG_TIME_ZONE })
}

export function formatOrgTime(input: string | Date, options: Intl.DateTimeFormatOptions, locale = 'en-AU'): string {
  return new Date(input).toLocaleTimeString(locale, { ...options, timeZone: ORG_TIME_ZONE })
}
