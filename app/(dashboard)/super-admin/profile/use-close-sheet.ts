'use client'

import { useRouter } from 'next/navigation'

/**
 * Closing a Profile sheet. Opened from the page (an intercepted route), it
 * goes back; opened straight from its URL, it goes to the Profile page.
 */
export function useCloseSheet(standalone: boolean) {
  const router = useRouter()
  return () => (standalone ? router.push('/super-admin/profile', { scroll: false }) : router.back())
}
