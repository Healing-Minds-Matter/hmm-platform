// The club's district (Sri Lanka's 25, by province, or the Maldives), used by
// the create and edit club forms. It places the club on the dashboard map.

import { FieldError } from '@/components/field-error'
import { DISTRICTS_BY_PROVINCE, MALDIVES } from '@/lib/districts'
import { CONTROL, Icon, LABEL, Required, SI } from './club-sheet'

// Chevron drawn as the select's background, as in the design.
const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2364748B' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`

export function DistrictSelect({ defaultValue, required }: { defaultValue?: string | null; required: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor="district" className={LABEL}>District{required && <Required />}</label>
      <div className="relative flex items-center">
        <Icon className="pointer-events-none absolute left-3 z-[1] h-4 w-4 text-hmm-muted">{SI.map}</Icon>
        <select
          id="district"
          name="district"
          required={required}
          defaultValue={defaultValue ?? ''}
          aria-describedby="district-hint"
          style={{ backgroundImage: CHEVRON }}
          className={`${CONTROL} h-[42px] cursor-pointer appearance-none bg-[length:12px] bg-[right_13px_center] bg-no-repeat pl-[38px] pr-[34px] invalid:text-hmm-placeholder [&_option]:text-hmm-ink`}
        >
          {/* A new club must choose; an older club without one may stay unset. */}
          {(required || !defaultValue) && <option value="">{required ? 'Choose a district' : 'Not chosen yet'}</option>}
          {DISTRICTS_BY_PROVINCE.map(p => (
            <optgroup key={p.province} label={`${p.province} Province`}>
              {p.districts.map(d => <option key={d} value={d}>{d}</option>)}
            </optgroup>
          ))}
          <optgroup label="Outside Sri Lanka">
            <option value={MALDIVES}>{MALDIVES}</option>
          </optgroup>
        </select>
      </div>
      <FieldError name="district" className="mt-0! text-hmm-err!" />
      <small id="district-hint" className="text-[12px] text-hmm-muted">Places the club on the dashboard map.</small>
    </div>
  )
}
