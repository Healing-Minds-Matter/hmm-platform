'use client'

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { SheetBody, SheetFooter, SideSheet } from '@/components/hmm/side-sheet'
import { BTN_S, P } from '../perm-ui'

// "Check a person's access" as a side sheet over the current tab.
export function CheckSheet({ children }: { children: ReactNode }) {
  const router = useRouter()
  const close = () => router.back()
  return (
    <SideSheet title="Check a person’s access" sub="See exactly what one person can do, and why." badge={P.search} onClose={close}>
      <SheetBody>{children}</SheetBody>
      <SheetFooter>
        <button type="button" onClick={close} className={BTN_S}>Close</button>
      </SheetFooter>
    </SideSheet>
  )
}
