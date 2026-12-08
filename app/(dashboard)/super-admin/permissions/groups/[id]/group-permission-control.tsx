'use client'

import { useState, useTransition } from 'react'
import { setGroupPermissionAction } from '@/actions/permissions'

type Setting = 'unset' | 'allow' | 'deny'

export function GroupPermissionControl({
  groupId,
  permission,
  label,
  initialSetting,
  allowLocked = false,
  lockedReasonId,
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

  const OPTIONS: { value: Setting; label: string }[] = [
    { value: 'unset', label: 'Not Set' },
    { value: 'allow', label: 'Allow' },
    { value: 'deny', label: 'Deny' },
  ]

  return (
    <div
      className="inline-flex rounded-lg bg-[#F1F5F9] p-1"
      role="radiogroup"
      aria-label={`${label} group setting`}
      aria-describedby={allowLocked ? lockedReasonId : undefined}
    >
      {OPTIONS.map(opt => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={setting === opt.value}
          disabled={isPending || (allowLocked && opt.value === 'allow')}
          title={allowLocked && opt.value === 'allow' ? 'Super Admins only' : undefined}
          onClick={() => apply(opt.value)}
          className={`rounded-[5px] px-3 py-1 text-[11px] font-semibold tracking-[0.24px] transition-colors disabled:opacity-50 ${
            setting === opt.value
              ? opt.value === 'allow'
                ? 'bg-green-100 text-green-700'
                : opt.value === 'deny'
                  ? 'bg-red-100 text-red-700'
                  : 'bg-white text-[#0F172A] shadow-sm'
              : 'text-[#475569] hover:text-[#0F172A] disabled:cursor-not-allowed disabled:hover:text-[#475569]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}
