'use client'

// "Publication Schedule" in the Champion's New / Edit announcement sheet
// (redesign task 13). Today's wording and rules (super-admin/announcements/
// announcement-fields.tsx, ScheduleFields) in the redesigned look. Posts the
// same fields: schedule_mode, publish_date, publish_time, expiry_date,
// expiry_time; lib/announcement-schedule.ts and the database check them again.
// Sri Lanka time. Edit: the stored publication moment is kept unless changed.

import { useState } from 'react'
import { FieldError } from '@/components/field-error'
import { LABEL } from '@/components/hmm/ui'
import { isoToOrgDateTime } from '@/lib/org-date'
import { orgDateOf } from '@/lib/announcement-schedule'
import { Choice, ERR, INPUT, Required, Toggle } from '@/app/(dashboard)/super-admin/announcements/sheet-fields'

const HELP = 'text-[12px] text-hmm-ink-2'

export function ChampionScheduleField({ publishIso, expiryIso }: { publishIso?: string | null; expiryIso?: string | null }) {
  const today = orgDateOf(new Date())
  const pub = publishIso ? isoToOrgDateTime(publishIso) : null
  const exp = expiryIso ? isoToOrgDateTime(expiryIso) : null
  const [mode, setMode] = useState<'now' | 'later'>(pub ? 'later' : 'now')
  const [pubDate, setPubDate] = useState(pub?.date ?? '')
  const [hasExpiry, setHasExpiry] = useState(!!exp)
  // An already-live announcement keeps its (past) date unless changed.
  const minDate = pub && pub.date < today ? pub.date : today

  return (
    <>
      <input type="hidden" name="schedule_mode" value={mode} />
      <Choice
        label="Publication Schedule"
        hideLabel
        value={mode}
        options={[{ value: 'now', label: 'Now' }, { value: 'later', label: pub ? 'Date & time' : 'Schedule Later' }]}
        onChange={setMode}
      />
      {mode === 'later' && (
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="publish_date" className={LABEL}>Date<Required /></label>
            <input id="publish_date" type="date" name="publish_date" required min={minDate} value={pubDate} onChange={e => setPubDate(e.target.value)} className={INPUT} />
            <FieldError name="publish_date" className={ERR} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="publish_time" className={LABEL}>Time (Sri Lanka){pubDate === today && <Required />}</label>
            <input id="publish_time" type="time" name="publish_time" required={pubDate === today} defaultValue={pub?.time ?? ''} aria-describedby="publish-time-hint" className={INPUT} />
            <FieldError name="publish_time" className={ERR} />
            <small id="publish-time-hint" className={HELP}>{pubDate === today ? 'Required today — later than now.' : 'Optional — start of the day if left empty.'}</small>
          </div>
        </div>
      )}
      <Toggle checked={hasExpiry} onChange={setHasExpiry} label="Set expiration date (auto-archive after this date and time)" />
      {hasExpiry && (
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="expiry_date" className={LABEL}>Expiry date<Required /></label>
            <input id="expiry_date" type="date" name="expiry_date" required min={mode === 'later' && pubDate ? pubDate : today} defaultValue={exp?.date ?? ''} className={INPUT} />
            <FieldError name="expiry_date" className={ERR} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="expiry_time" className={LABEL}>Time (Sri Lanka)</label>
            <input id="expiry_time" type="time" name="expiry_time" defaultValue={exp?.time ?? ''} aria-describedby="expiry-time-hint" className={INPUT} />
            <FieldError name="expiry_time" className={ERR} />
            <small id="expiry-time-hint" className={HELP}>Optional — end of the day if left empty.</small>
          </div>
        </div>
      )}
    </>
  )
}
