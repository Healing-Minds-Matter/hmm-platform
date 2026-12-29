// HMM-565: one name rule for Champions and Gatekeepers. Letters in any script
// (so Sinhala and Tamil names work), spaces, full stops, apostrophes and
// hyphens; it must start with a letter.

export const PERSON_NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u
export const PERSON_NAME_ERROR = 'Full name can only contain letters, spaces, full stops, apostrophes and hyphens.'

/**
 * For an edit form: the error for a name that breaks the rule, or null. A name
 * left as it was is accepted, so a person added before the rule (for example
 * with a number in their name) can still have their other details saved.
 */
export function editedNameError(name: string, previous: string | null | undefined): string | null {
  if (previous != null && name.replace(/\s+/g, ' ') === previous.trim().replace(/\s+/g, ' ')) return null
  return PERSON_NAME_RE.test(name) ? null : PERSON_NAME_ERROR
}
