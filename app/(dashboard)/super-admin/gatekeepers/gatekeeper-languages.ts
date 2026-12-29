// Preferred-language choices on the Super Admin Add / Edit Gatekeeper forms.

/** Every language a Gatekeeper can have saved (the server and the mobile app accept all three). */
const ALL_LANGUAGES = [
  { value: 'en', label: 'English (Primary)' },
  { value: 'si', label: 'Sinhala' },
  { value: 'ta', label: 'Tamil' },
] as const

/** The languages the forms offer. */
export const OFFERED_LANGUAGES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'en', label: 'English (Primary)' },
  // Phase 1 is English only. Sinhala/Tamil are planned for later:
  // remove the comment marks below to offer them again (HMM-507).
  // { value: 'si', label: 'Sinhala' },
  // { value: 'ta', label: 'Tamil' },
]

/**
 * The options to show: those offered, plus the Gatekeeper's saved language if
 * it isn't offered, so editing doesn't quietly change it to English.
 */
export function languageOptions(savedLanguage?: string | null) {
  if (!savedLanguage || OFFERED_LANGUAGES.some(l => l.value === savedLanguage)) return OFFERED_LANGUAGES
  const saved = ALL_LANGUAGES.find(l => l.value === savedLanguage)
  return saved ? [...OFFERED_LANGUAGES, saved] : OFFERED_LANGUAGES
}
