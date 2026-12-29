// Preferred-language choices on the Champion Add / Edit Gatekeeper forms, the
// same rule as Super Admin's (super-admin/gatekeepers/gatekeeper-languages.ts).
// The words are in text.ts.
import { GATEKEEPER_FORMS_TEXT } from './text'

/** Every language a Gatekeeper can have saved (the server and the mobile app accept all three). */
export type LanguageCode = keyof typeof GATEKEEPER_FORMS_TEXT.languages

/** The languages the forms offer. */
export const OFFERED_LANGUAGES: readonly LanguageCode[] = [
  'en',
  // Phase 1 is English only. Sinhala/Tamil are planned for later:
  // remove the comment marks below to offer them again (HMM-507).
  // 'si',
  // 'ta',
]

/**
 * The options to show: those offered, plus the Gatekeeper's saved language if
 * it isn't offered, so editing doesn't quietly change it to English.
 */
export function languageOptions(saved?: string | null): readonly LanguageCode[] {
  if (!saved || (OFFERED_LANGUAGES as readonly string[]).includes(saved)) return OFFERED_LANGUAGES
  return saved in GATEKEEPER_FORMS_TEXT.languages ? [...OFFERED_LANGUAGES, saved as LanguageCode] : OFFERED_LANGUAGES
}
