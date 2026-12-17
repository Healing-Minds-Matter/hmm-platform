'use client'

// Name and initials in the Champion top bar, with My profile, Dashboard and
// Log out (which asks first).

import { useRef, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { logoutAction } from '@/actions/auth'
import { Icon } from '@/components/hmm/ui'
import { ModalOverlay } from '@/components/modal-overlay'
import { SHELL_TEXT } from '@/lib/champion/text'
import { CI } from './shell-icons'
import { DIALOG_BTN, MENU_ITEM } from './shell-styles'
import { useDismiss } from './use-dismiss'

const T = SHELL_TEXT.account
const L = SHELL_TEXT.logOut

export function initials(name: string): string {
  return name.trim().split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
}

export function AccountMenu({ fullName }: { fullName: string }) {
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [isPending, startTransition] = useTransition()
  const box = useRef<HTMLDivElement>(null)
  // Focus returns here after the log-out pop-up closes (its menu item is gone by then).
  const button = useRef<HTMLButtonElement>(null)
  useDismiss(open, box, how => {
    setOpen(false)
    if (how === 'escape') button.current?.focus()
  })

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-hmm-md py-1 pl-2.5 pr-1.5 text-left transition-colors hover:bg-hmm-subtle focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus"
      >
        <span className="leading-[1.25] max-lg:sr-only">
          <span className="block text-[13px] font-bold text-hmm-ink">{fullName}</span>
          <span className="block text-[11.5px] leading-[17.5px] text-hmm-muted">{SHELL_TEXT.role}</span>
        </span>
        <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-full border border-hmm-glass-line bg-hmm-navy text-[12.5px] font-semibold text-hmm-surface">
          {initials(fullName)}
        </span>
        <span className="sr-only">{T.menu}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+8px)] z-50 flex min-w-[200px] flex-col rounded-[14px] border border-hmm-line bg-hmm-surface p-1.5 text-hmm-ink shadow-[0_20px_40px_-16px_rgba(0,0,0,.45)]"
        >
          <Link href="/champion/profile" role="menuitem" onClick={() => setOpen(false)} className={MENU_ITEM}>
            <Icon className="h-4 w-4 flex-none text-hmm-muted">{CI.user}</Icon>{T.profile}
          </Link>
          <Link href="/champion" role="menuitem" onClick={() => setOpen(false)} className={MENU_ITEM}>
            <Icon className="h-4 w-4 flex-none text-hmm-muted">{CI.dash}</Icon>{T.dashboard}
          </Link>
          <hr className="my-1 border-hmm-line" />
          <button
            type="button"
            role="menuitem"
            onClick={() => { setOpen(false); setConfirming(true) }}
            className={`${MENU_ITEM} text-hmm-err`}
          >
            <Icon className="h-4 w-4 flex-none">{CI.out}</Icon>{T.logOut}
          </button>
        </div>
      )}

      {/* Drawn into <body>: the top bar's blur would otherwise trap it inside the bar. */}
      {confirming && createPortal(
        <ModalOverlay
          onClose={() => { if (!isPending) setConfirming(false) }}
          returnFocusRef={button}
          maxWidth={400}
          backdropClassName="hmm-fade z-[200] bg-hmm-scrim backdrop-blur-[4px]"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            aria-describedby="logout-confirm-desc"
            className="hmm-pop w-full rounded-hmm-xl border border-hmm-line bg-hmm-surface p-6 text-center font-hmm-ui text-hmm-ink shadow-hmm-lg"
          >
            <div aria-hidden="true" className="mx-auto mb-3.5 grid h-[52px] w-[52px] place-items-center rounded-full bg-hmm-err-soft text-hmm-err">
              <Icon className="h-6 w-6">{CI.out}</Icon>
            </div>
            <h2 id="logout-confirm-title" className="mb-1.5 font-hmm-display text-[18px] font-bold leading-[1.3] tracking-normal!">{L.title}</h2>
            <p id="logout-confirm-desc" className="mb-5 text-[13.5px] leading-[1.55] text-hmm-ink-2">{L.body}</p>
            <div className="flex gap-2.5">
              {/* The safe choice has focus when the pop-up opens. */}
              <button
                autoFocus
                type="button"
                disabled={isPending}
                onClick={() => setConfirming(false)}
                className={`${DIALOG_BTN} border border-hmm-line-strong text-hmm-ink hover:bg-hmm-subtle`}
              >
                {L.cancel}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => startTransition(() => logoutAction())}
                className={`${DIALOG_BTN} bg-hmm-err text-white [.hmm-dark_&]:text-[#0A1322]`}
              >
                {isPending ? L.busy : L.confirm}
              </button>
            </div>
          </div>
        </ModalOverlay>,
        document.body,
      )}
    </div>
  )
}
