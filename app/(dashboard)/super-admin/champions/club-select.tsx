// The Assigned Club dropdown on the Add / Edit Champion sheets and the Add
// Gatekeeper sheet: active clubs only, styled like the club sheets' District
// select.

import Link from 'next/link'
import { FieldError } from '@/components/field-error'
import { CONTROL, Icon, LABEL, Required, SI } from '../clubs/club-sheet'

const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`

export function ClubSelect({ clubs, defaultValue, help, label = 'Assigned Club', onChange }: {
  clubs: { id: string; name: string; paused?: boolean }[]; defaultValue?: string | null; help?: string; label?: string
  /** Called with the chosen club's id (e.g. to show its champion). */
  onChange?: (clubId: string) => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor="club_id" className={LABEL}>{label}<Required /></label>
      {clubs.length === 0 ? (
        <p className="m-0 text-[13px] text-hmm-err">
          No active clubs available.{' '}
          <Link href="/super-admin/clubs/new" className="font-semibold underline">Create a club first.</Link>
        </p>
      ) : (
        <div className="relative flex items-center">
          <Icon className="pointer-events-none absolute left-3 z-[1] h-4 w-4 text-hmm-muted">{SI.club}</Icon>
          <select
            id="club_id"
            name="club_id"
            required
            defaultValue={defaultValue ?? ''}
            onChange={onChange && (e => onChange(e.target.value))}
            aria-describedby={help ? 'club_id-hint' : undefined}
            style={{ backgroundImage: CHEVRON }}
            className={`${CONTROL} h-[42px] cursor-pointer appearance-none bg-[length:12px] bg-[right_13px_center] bg-no-repeat pl-[38px] pr-[34px] invalid:text-hmm-placeholder [&_option]:text-hmm-ink`}
          >
            <option value="" disabled>Select an active club…</option>
            {clubs.map(c => <option key={c.id} value={c.id}>{c.paused ? `${c.name} (paused)` : c.name}</option>)}
          </select>
        </div>
      )}
      {/* HMM-W27: the club the form started from, so the server can tell a
          deliberate move from a quiet one. */}
      {defaultValue && <input type="hidden" name="original_club_id" value={defaultValue} />}
      <FieldError name="club_id" className="mt-0! text-hmm-err!" />
      {help && <small id="club_id-hint" className="text-[12px] text-hmm-muted">{help}</small>}
    </div>
  )
}
