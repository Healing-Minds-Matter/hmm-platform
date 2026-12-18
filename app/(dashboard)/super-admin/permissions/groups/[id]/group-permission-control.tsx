'use client'

import { useId, useState, useTransition } from 'react'
import { setGroupPermissionAction } from '@/actions/permissions'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { SAVED, saveWith } from '../../permissions-view'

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

// Saves at once. If the save fails it goes back to the old setting and says
// why underneath, like a role default's switch (HMM-496).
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
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const showSaved = useSavedMessage()
  const errorId = useId()

  function apply(next: Setting) {
    if (next === 'allow' && allowLocked) return
    const before = setting
    setSetting(next)
    setError(null)
    startTransition(async () => {
      const failure = await saveWith(setGroupPermissionAction, { group_id: groupId, permission, setting: next }, () => showSaved(SAVED.groupPermissionChanged))
      if (failure) {
        setSetting(before)
        setError(failure.error)
      }
    })
  }

  return (
    <div className="inline-flex flex-col items-end gap-1 max-sm:items-start">
      <div
        className="inline-flex gap-0.5 rounded-[9px] bg-hmm-subtle p-[3px]"
        role="radiogroup"
        aria-label={`${label} group setting`}
        aria-describedby={[allowLocked && lockedReasonId, error && errorId].filter(Boolean).join(' ') || undefined}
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
      {error && <p id={errorId} role="alert" className="m-0 max-w-[220px] whitespace-normal text-right text-[12px] leading-4 text-hmm-err max-sm:text-left">{error}</p>}
    </div>
  )
}
