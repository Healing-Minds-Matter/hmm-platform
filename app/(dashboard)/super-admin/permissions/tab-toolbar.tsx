'use client'

// Search box (and an optional button) at the top of a Permissions tab's list
// (portal redesign, HMM-346). The search lives in the URL (?q=), so the
// server filters and a link or refresh keeps it; paging starts again at 1.

import Link from 'next/link'
import { ListToolbar } from '@/components/hmm/list-toolbar'
import { usePendingNav } from '@/components/hmm/pending-nav'
import { Icon } from '@/components/hmm/ui'
import { BTN_P, P } from './perm-ui'
import { tabHref } from './permissions-view'

export function TabToolbar({ path, q, searchLabel, placeholder, action }: {
  path: string
  q: string
  searchLabel: string
  placeholder: string
  /** e.g. { href: '…/exceptions/new', label: 'Add exception' }; opens as a sheet. */
  action?: { href: string; label: string }
}) {
  const { navigate } = usePendingNav()
  return (
    <ListToolbar searchLabel={searchLabel} placeholder={placeholder} query={q} onSearch={value => navigate(tabHref(path, { q: value }), { replace: true })}>
      {action && (
        <Link href={action.href} scroll={false} className={`${BTN_P} ml-auto max-sm:ml-0`}>
          <Icon className="h-4 w-4">{P.plus}</Icon>{action.label}
        </Link>
      )}
    </ListToolbar>
  )
}
