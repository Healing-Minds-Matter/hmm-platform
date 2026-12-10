'use client'

// A table row that opens a page when clicked anywhere (portal redesign, Dec
// 2026). The row's name cell holds the real link, which keyboard and
// screen-reader users (and new-tab clicks) use; this only widens the click area.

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
