'use client'

import Link from 'next/link'
import { useSelectedLayoutSegment } from 'next/navigation'
import { Icon } from '@/components/hmm/ui'
import { BTN_S, P } from '../perm-ui'

// The header's "Check a person's access" button, which opens the sheet. Not
// shown on the full page: the sheet would open a second copy over it (HMM-502).
export function CheckAccessButton() {
  // The page under any open sheet, so the button stays while the sheet is open.
  if (useSelectedLayoutSegment() === 'check') return null
  return (
    <Link href="/super-admin/permissions/check" scroll={false} className={BTN_S}>
      <Icon className="h-4 w-4">{P.search}</Icon>Check a person’s access
    </Link>
  )
}
