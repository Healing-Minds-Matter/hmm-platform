'use client'

// The Champion top-bar bell. Works like components/notification-bell.tsx:
// opening the list marks the shown notifications read.

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { markNotificationsReadAction } from '@/actions/certificates'
import { Icon } from '@/components/hmm/ui'
import type { BellNotification } from '@/components/notification-bell'
import { SHELL_TEXT, fill, timeAgo } from '@/lib/champion/text'
import { CI } from './shell-icons'
import { ICON_BTN } from './shell-styles'
import { useDismiss } from './use-dismiss'

const T = SHELL_TEXT.notifications

export function ChampionBell({ notifications, unread }: { notifications: BellNotification[]; unread: number }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  // Shown as new while the list is open, even after they're marked read.
  const [seen, setSeen] = useState<Set<string>>(new Set())
  const box = useRef<HTMLDivElement>(null)
  useDismiss(open, box, () => setOpen(false))

  const toggle = async () => {
    const opening = !open
    setOpen(opening)
    if (!opening) return
    const ids = notifications.filter(n => !n.read).map(n => n.id)
    if (!ids.length) return
    setSeen(new Set(ids))
    await markNotificationsReadAction(ids)
    router.refresh()
  }

  const isNew = (n: BellNotification) => !n.read || seen.has(n.id)
  const newCount = notifications.filter(isNew).length

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? fill(T.unread, { n: unread }) : T.title}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={ICON_BTN}
      >
        <Icon className="h-[19px] w-[19px]">{CI.bell}</Icon>
        {unread > 0 && (
          <span aria-hidden="true" className="hmm-ping absolute right-2.5 top-[9px] h-[7px] w-[7px] rounded-full border-2 border-hmm-page bg-hmm-err" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={T.title}
          className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-hmm-lg border border-hmm-line bg-hmm-surface text-left text-hmm-ink shadow-hmm-lg max-[760px]:fixed max-[760px]:inset-x-3 max-[760px]:top-16 max-[760px]:w-auto"
        >
          <div className="flex items-center gap-2.5 px-4 pb-2.5 pt-3.5">
            <b className="font-hmm-display text-[15px] font-bold leading-[1.2]">{T.title}</b>
            {newCount > 0 && (
              <span className="rounded-full bg-hmm-amber-tint px-2 py-0.5 text-[11.5px] font-semibold text-hmm-amber-ink">{fill(T.newCount, { n: newCount })}</span>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="px-4 py-7 text-center text-[13px] text-hmm-muted">{T.empty}</p>
          ) : (
            <ul className="max-h-[min(420px,60vh)] overflow-y-auto px-1.5 pb-1.5">
              {notifications.map(n => {
                const body = (
                  <div className="grid grid-cols-[32px_1fr_8px] items-start gap-2.5 p-2.5">
                    <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-[10px] bg-hmm-warn-soft text-hmm-warn">
                      <Icon className="h-4 w-4">{CI.cert}</Icon>
                    </span>
                    <div className="min-w-0 break-words">
                      <p className={`text-[13px] leading-[1.45] ${isNew(n) ? 'text-hmm-ink-2' : 'text-hmm-muted'}`}>{n.body}</p>
                      <p className="mt-0.5 text-[11.5px] text-hmm-muted">{timeAgo(n.created_at)}</p>
                    </div>
                    {isNew(n) && (
                      <span className="mt-1.5 h-2 w-2 rounded-full bg-hmm-amber"><span className="sr-only">{T.isNew}</span></span>
                    )}
                  </div>
                )
                return (
                  <li key={n.id}>
                    {n.href ? (
                      <Link href={n.href} onClick={() => setOpen(false)} className="block rounded-hmm-md hover:bg-hmm-subtle focus:outline-none focus-visible:bg-hmm-subtle focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hmm-focus">{body}</Link>
                    ) : body}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
