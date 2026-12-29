// Which design a sign-in page wears. Only the look depends on this: the forms,
// messages and checks are the same for everyone.
import type { Portal } from '@/lib/portals'

/** 'champion' is the Champion portal design; 'default' is the Super Admin pages. */
export type AuthLook = 'default' | 'champion'

export function lookForPortal(portal: Portal): AuthLook {
  return portal === 'champion' ? 'champion' : 'default'
}
