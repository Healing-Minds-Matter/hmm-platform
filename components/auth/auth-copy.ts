// Small choices the sign-in pages make, kept out of the components so they can
// be unit-tested (portal redesign, HMM-319).
import type { LinkProblem, Portal } from '@/lib/portals'
import type { Theme } from '@/lib/theme'

/** The small label under the greeting: which portal this page signs in to. */
export function portalChip(portal: Portal): string {
  return portal === 'champion' ? 'Champion portal' : 'Super Admin portal'
}

const PORTAL_NAME: Record<Portal, string> = { super_admin: 'Super Admin', champion: 'Champion' }

/**
 * Shown after every forgot-password request (HMM-547). Each portal only emails
 * its own accounts, so it names the portal, never the account: the words are
 * the same for every email address and true for all of them.
 */
export function resetSentCopy(portal: Portal) {
  const other: Portal = portal === 'champion' ? 'super_admin' : 'champion'
  return {
    body: `If this email belongs to a ${PORTAL_NAME[portal]} account, we’ve sent a reset link. Please check your inbox and open the link in this browser.`,
    other,
    otherQuestion: `${PORTAL_NAME[other]}?`,
    otherLink: `Use the ${PORTAL_NAME[other]} page`,
  }
}

/** Why a reset link couldn't be used. */
export const LINK_PROBLEM_MESSAGE: Record<LinkProblem, string> = {
  expired: 'Your reset link has expired or has already been used. Please request a new one.',
  other_browser: 'Reset links work once, and only in the browser where you asked for them. Please request a new link here, then open it in this browser.',
}

/** Reads what linkProblemQuery() (lib/portals.ts) put in the address. */
export function linkProblemFrom(error: unknown, reason: unknown): LinkProblem | null {
  if (error !== 'link_expired') return null
  return reason === 'other_browser' ? 'other_browser' : 'expired'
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
