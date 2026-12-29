// HMM-634: "View certification journeys" decides whether a Champion sees
// their club's Gatekeepers' certificates. Without it the database returns
// none, so screens say so instead of showing everyone as uncertified.
// Super Admins always see them; everyone always sees their own.

export const CERT_VIEW_PERMISSION = 'certifications.journey.view'

export const NO_CERT_VIEW_MESSAGE = "You don't have permission to view certifications."
