'use client'

// The top-bar bell (Story 10.14 Sc03): a real unread count and the latest
// notifications. Opening it marks the shown ones read.

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { markNotificationsReadAction } from '@/actions/certificates'

export type BellNotification = { id: string; body: string; created_at: string; read: boolean; href: string | null }

function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

export function NotificationBell({ notifications, unread }: { notifications: BellNotification[]; unread: number }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  // Shown as unread while the dropdown is open, even after they're marked read.
  const [seen, setSeen] = useState<Set<string>>(new Set())
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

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

  const newCount = notifications.filter(n => !n.read || seen.has(n.id)).length

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative grid h-[38px] w-[38px] place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle hover:text-hmm-ink focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-[19px] w-[19px]">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span aria-hidden="true" className="absolute right-2.5 top-[9px] h-[7px] w-[7px] rounded-full border-2 border-hmm-page bg-hmm-err box-content motion-safe:animate-pulse" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="hmm-pop absolute right-0 top-[calc(100%+10px)] z-50 w-[min(380px,calc(100vw-24px))] max-sm:fixed max-sm:inset-x-4 max-sm:top-16 max-sm:w-auto overflow-hidden rounded-2xl border border-hmm-line bg-hmm-surface text-left text-hmm-ink shadow-hmm-lg"
        >
          <div className="flex items-center gap-2.5 px-4 pb-2.5 pt-3.5">
            <b className="text-[15px] font-bold leading-[1.2]">Notifications</b>
            {newCount > 0 && (
              <span className="rounded-full bg-hmm-amber-tint px-2 py-0.5 text-[11.5px] font-semibold text-hmm-amber-ink">{newCount} new</span>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="px-4 py-7 text-center text-[13px] text-hmm-muted">You’re all caught up.</p>
          ) : (
            <ul className="max-h-[min(420px,60vh)] overflow-y-auto px-1.5 pb-1.5">
              {notifications.map(n => {
                const isNew = !n.read || seen.has(n.id)
                const body = (
                  <div className="grid grid-cols-[1fr_8px] items-start gap-2.5 rounded-xl p-2.5">
                    <div className="min-w-0">
                      <p className={`text-[13px] leading-[1.45] ${isNew ? 'text-hmm-ink' : 'text-hmm-muted'}`}>{n.body}</p>
                      <p className="mt-0.5 text-[11.5px] text-hmm-muted">{timeAgo(n.created_at)}</p>
                    </div>
                    <span aria-hidden="true" className={`mt-1.5 h-2 w-2 rounded-full ${isNew ? 'bg-hmm-amber' : 'invisible'}`} />
                    {isNew && <span className="sr-only">New</span>}
                  </div>
                )
                return (
                  <li key={n.id}>
                    {n.href ? (
                      <Link href={n.href} onClick={() => setOpen(false)} className="block rounded-xl hover:bg-hmm-subtle focus:outline-none focus-visible:bg-hmm-subtle focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hmm-focus">{body}</Link>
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
