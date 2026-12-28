// Class strings shared by the redesigned Profile page and its sheets (HMM-349).
//
// focus-visible:outline-solid matters: the shared classes pair
// focus:outline-none with focus-visible:outline-2, and outline-none sets
// Tailwind's outline style to "none", so without outline-solid no focus ring
// is drawn (found in W5 QA, 8 Dec). Every focus ring here adds it.

import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/hmm/ui'

export const FOCUS_RING = 'focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus'

export const PRIMARY = `${BTN_PRIMARY} focus-visible:outline-solid`
export const SECONDARY = `${BTN_SECONDARY} focus-visible:outline-solid`

/** Small text button, e.g. "Change" next to a panel heading. */
export const TEXT_LINK = `inline-flex items-center gap-1 rounded text-[12.5px] font-semibold normal-case tracking-normal text-hmm-link hover:underline ${FOCUS_RING}`

export const FIELD_LABEL = 'text-[13px] font-semibold text-hmm-ink'

// 16px, not 13.5px, in the sheets' email and password boxes: iOS Safari zooms
// the whole page when a focused box's text is under 16px (Fix J).
export const BOX = 'h-[42px] w-full rounded-xl border border-hmm-line-strong bg-hmm-surface px-3 text-hmm-ink placeholder:text-hmm-placeholder focus:border-transparent focus:outline-solid focus:outline-2 focus:outline-hmm-focus aria-invalid:border-hmm-err aria-invalid:bg-hmm-err-soft'

export const HINT = 'text-[12px] text-hmm-muted'

/** Field messages use the theme's red so they stay readable in dark mode. */
export const FIELD_ERROR = 'mt-0! text-hmm-err!'
