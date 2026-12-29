// HMM-637: when the signed-in person's profile can't be read because of a
// database or network fault (not because it is missing or inactive), nobody is
// signed out or bounced between pages. They see this message and can try the
// same address again. Shared by middleware.ts (profile-lookup-error-page.ts)
// and the dashboard layout (components/profile-lookup-error.tsx).

export const PROFILE_LOOKUP_ERROR_TITLE = 'Something went wrong'
export const PROFILE_LOOKUP_ERROR_MESSAGE = 'Something went wrong. Please try again.'
export const TRY_AGAIN_LABEL = 'Try again'

// PostgREST's "no row" answer to .single(): a missing profile, not a fault.
const NO_ROW_CODE = 'PGRST116'

/** True when a profile query failed for a reason other than "no such row". */
export function isProfileLookupFault(error: { code?: string | null } | null | undefined): boolean {
  return !!error && error.code !== NO_ROW_CODE
}
