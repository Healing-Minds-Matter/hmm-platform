'use client'

// A Clubs table row that opens the club page when clicked anywhere. The club
// name inside is a real link, so keyboard and screen-reader users get one tab
// stop per row and the usual link behaviour; clicks on the row's own buttons
// and links are left alone.

import { useRouter } from 'next/navigation'
import type { MouseEvent, ReactNode } from 'react'

export function ClubRow({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const router = useRouter()
  function onClick(e: MouseEvent<HTMLTableRowElement>) {
    if ((e.target as HTMLElement).closest('a, button, form, input, select, textarea')) return
    if (window.getSelection()?.toString()) return   // selecting text, not opening
    router.push(href)
  }
  return <tr onClick={onClick} className={className}>{children}</tr>
}
