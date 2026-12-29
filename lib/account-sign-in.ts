// Client-safe — no server-only imports.

// Review Finding 2 / Release Readiness row G: shown on a Champion's Edit
// Gatekeeper form (and returned by the server). Only a Super Admin can change
// a Gatekeeper's sign-in email, whether or not they have signed in yet.
export const CHAMPION_EMAIL_LOCKED =
  'Only a Super Admin can change a Gatekeeper’s email. Ask a Super Admin if it needs correcting.'

// Review Finding 3: Gatekeepers registered with "send later" (no welcome email yet).
export const SEND_LATER_DONE =
  'Gatekeeper registered. No email has been sent yet. When they’re ready, open their page and press “Resend welcome email”: it emails them a link to set their own password.'
export const BULK_SEND_LATER_NOTE =
  'No email sent yet. Send it from their page when they’re ready.'
