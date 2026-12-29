// HMM-638: changing the password needs a recent sign-in (Supabase "Secure
// password change": within 24 hours). Shared by changePasswordAction and both
// Change password sheets (Super Admin and Champion profile).

export const PASSWORD_REAUTH_MESSAGE = 'For your security, please sign out and sign in again before changing your password.'

/** Supabase's answer when the sign-in is too old to change the password. */
export function isReauthenticationError(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!error) return false
  return error.code === 'reauthentication_needed' || /reauthentication/i.test(error.message ?? '')
}
