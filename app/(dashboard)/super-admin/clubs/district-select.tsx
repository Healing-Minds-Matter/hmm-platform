// The club's district (Sri Lanka's 25, by province, or the Maldives), used by
// the create and edit club forms. It places the club on the dashboard map.

import { FieldError } from '@/components/field-error'
import { DISTRICTS_BY_PROVINCE, MALDIVES } from '@/lib/districts'

export function DistrictSelect({ defaultValue, required }: { defaultValue?: string | null; required: boolean }) {
  return (
    <div>
      <label htmlFor="district" className="mb-1.5 block text-[13px] font-medium text-[#0F172A]">
        District {required && <span className="text-[#DC2626]">*</span>}
      </label>
      <select
        id="district"
        name="district"
        required={required}
        defaultValue={defaultValue ?? ''}
        aria-describedby="district-hint"
        className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-transparent focus:outline-none focus:ring-2 focus:ring-[#1E4BB8]"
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
      <FieldError name="district" />
      <p id="district-hint" className="mt-1.5 text-[11px] text-[#94A3B8]">Places the club on the dashboard map.</p>
    </div>
  )
}
