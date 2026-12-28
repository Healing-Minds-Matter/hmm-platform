// Small choices the sign-in pages make, kept out of the components so they can
// be unit-tested (portal redesign, HMM-319).
import type { Portal } from '@/lib/portals'
import type { Theme } from '@/lib/theme'

/** The small label under the greeting: which portal this page signs in to. */
export function portalChip(portal: Portal): string {
  return portal === 'champion' ? 'Champion portal' : 'Super Admin portal'
}

/** "Welcome" in the other two languages Gatekeepers and Champions speak. */
export const GREETINGS = [
  { lang: 'si', text: 'ආයුබෝවන්' },
  { lang: 'ta', text: 'வணக்கம்' },
] as const

/** The words that appear in the panel's video, for screen readers. */
export const PANEL_MESSAGE = 'So many minds, carrying so much. One conversation can bring them closer to care.'

// The files live in public/auth/ on purpose: middleware.ts sends a signed-out
// visitor asking for any other .mp4 to the login page, but /auth/ is public.
export function panelVideo(theme: Theme): string {
  return theme === 'dark' ? '/auth/hmm-calm-dark.mp4' : '/auth/hmm-calm-light.mp4'
}

/** The visitor's own Pause/Play choice wins; until then, follow "reduce motion". */
export function isPaused(choice: boolean | null, reducedMotion: boolean): boolean {
  return choice ?? reducedMotion
}
