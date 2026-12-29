'use client'

// A link that opens the Change password sheet (Champion redesign 15), copied
// from super-admin/profile/sheet-link.tsx. Opening it is a server round
// trip that can take a few seconds on a cold start; without a cue the click
// looked like it did nothing (QA, 8 Dec). While it loads, the link says
// "Opening…" and is marked busy. Modified clicks (new tab etc.) act as normal links.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition, type ReactNode } from 'react'

export function SheetLink({ href, className, label, children }: {
  href: string
  className: string
  /** Accessible name, e.g. "Change sign-in email". */
  label?: string
  children: ReactNode
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <Link
      href={href}
      scroll={false}
      aria-label={label}
      aria-busy={pending || undefined}
      className={`${className} ${pending ? 'cursor-progress opacity-70' : ''}`}
      onClick={e => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        startTransition(() => router.push(href, { scroll: false }))
      }}
    >
      {pending ? 'Opening…' : children}
    </Link>
  )
}
