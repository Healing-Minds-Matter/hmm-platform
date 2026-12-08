'use client'

import { useState, useTransition } from 'react'
import { setGroupPermissionAction } from '@/actions/permissions'

type Setting = 'unset' | 'allow' | 'deny'

const OPTIONS: { value: Setting; label: string }[] = [
  { value: 'unset', label: 'Not set' },
  { value: 'allow', label: 'Allow' },
  { value: 'deny', label: 'Deny' },
]

const SELECTED: Record<Setting, string> = {
  unset: 'bg-hmm-glass-strong text-hmm-ink shadow-[var(--hmm-shadow)]',
  allow: 'bg-hmm-ok-soft text-[#166534] [.hmm-dark_&]:text-hmm-ok',
  deny: 'bg-hmm-err-soft text-[#991b1b] [.hmm-dark_&]:text-hmm-err',
}

// Same saving as before the redesign; only the look changed.
export function GroupPermissionControl({
  groupId,
  permission,
  label,
  initialSetting,
  allowLocked = false,
  lockedReasonId,
  disabled = false,
}: {
  groupId: string
  permission: string
  /** The permission's plain-English name, read out by screen readers. */
  label: string
  initialSetting: Setting
  /** Super-Admin-only key (Story 10.15 Sc02): Allow can't be chosen; the database refuses it too. */
  allowLocked?: boolean
  /** Id of the text explaining why Allow is locked. */
  lockedReasonId?: string
  /** An archived group: shown, not changeable. */
  disabled?: boolean
}) {
  const [setting, setSetting] = useState<Setting>(initialSetting)
  const [isPending, startTransition] = useTransition()

  function apply(next: Setting) {
    if (next === 'allow' && allowLocked) return
    setSetting(next)
    const fd = new FormData()
    fd.set('group_id', groupId)
    fd.set('permission', permission)
    fd.set('setting', next)
    startTransition(async () => {
      await setGroupPermissionAction(fd)
    })
  }

  return (
    <div
      className="inline-flex gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]"
      role="radiogroup"
      aria-label={`${label} group setting`}
      aria-describedby={allowLocked ? lockedReasonId : undefined}
    >
      {OPTIONS.map(opt => {
        const selected = setting === opt.value
        const locked = allowLocked && opt.value === 'allow'
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled || isPending || locked}
            title={locked ? 'Super Admins only' : undefined}
            onClick={() => !selected && apply(opt.value)}
            className={`whitespace-nowrap rounded-[7px] px-2.5 py-[5px] text-[12px] font-semibold transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus disabled:cursor-not-allowed ${
              selected ? SELECTED[opt.value] : 'text-hmm-ink-2 hover:text-hmm-ink disabled:opacity-50 disabled:hover:text-hmm-ink-2'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
