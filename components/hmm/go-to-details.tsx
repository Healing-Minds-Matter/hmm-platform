'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// HMM-574: a Reactivate sheet or page for someone who is already active (most
// often straight after the reactivation itself: the action's revalidatePath
// re-renders this route before the form can close) goes to their details
// page instead of a dead end. replace, so Back doesn't reopen the sheet.
export function GoToDetails({ href, message }: { href: string; message?: string }) {
  const router = useRouter()
  useEffect(() => {
    router.replace(href, { scroll: false })
  }, [router, href])

  if (!message) return null
  return (
    <div data-hmm-page className="p-6 max-sm:p-4">
      <p role="status" className="text-sm text-hmm-ink-2">
        {message} <Link href={href} replace className="underline">Open their details</Link>
      </p>
    </div>
  )
}
