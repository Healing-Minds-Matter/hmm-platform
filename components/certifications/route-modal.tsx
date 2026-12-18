'use client'

import { useRouter } from 'next/navigation'
import { ModalOverlay } from '@/components/modal-overlay'

// Wraps a form shown as a pop-up over the page it was opened from
// (intercepting route). Backdrop click or Escape goes back. 'sheet' slides
// in from the right (redesigned forms, e.g. New / Edit certification type).
export function RouteModal({ children, variant = 'center', maxWidth }: {
  children: React.ReactNode
  variant?: 'center' | 'sheet'
  maxWidth?: number
}) {
  const router = useRouter()
  return <ModalOverlay onClose={() => router.back()} variant={variant} maxWidth={maxWidth}>{children}</ModalOverlay>
}
