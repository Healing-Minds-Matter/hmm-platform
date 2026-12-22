'use client'

// A table row that opens a resource's page when clicked anywhere (Champion
// redesign 14; a Champion copy of the Super Admin LinkRow). The title cell
// holds the real link, which keyboard and screen-reader users (and new-tab
// clicks) use; this only widens the click area.

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'

export function LinkRow({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const router = useRouter()
  return (
    <tr
      className={className}
      onClick={e => {
        if ((e.target as HTMLElement).closest('a, button')) return
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        router.push(href)
      }}
    >
      {children}
    </tr>
  )
}
