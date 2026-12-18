'use client'

import { useId, useState, useTransition } from 'react'
import { updateRoleDefaultAction } from '@/actions/permissions'
import { useSavedMessage } from '@/components/hmm/saved-message'
import { saveRoleDefault } from '@/lib/role-default-save'
import { roleDefaultSaved } from './permissions-view'

// A role default's on/off switch. Saves at once; if the save fails the switch
// flips back and says why (Fix L). The design has no error state, so the
// message sits under the switch in the redesign's error colour.
export function RoleDefaultToggle({
  role,
  permission,
  label,
  initialEnabled,
}: {
  role: 'champion' | 'gatekeeper'
  permission: string
  /** The permission's name, read out by screen readers (Fix L). */
  label: string
  initialEnabled: boolean
}) {
  const [enabled, setEnabled] = useState(initialEnabled)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const showSaved = useSavedMessage()
  const errorId = useId()

  function toggle() {
    const next = !enabled
    setEnabled(next)
    setError(null)
    const fd = new FormData()
    fd.set('role', role)
    fd.set('permission', permission)
    fd.set('is_enabled', String(next))
    startTransition(async () => {
      const failure = await saveRoleDefault(updateRoleDefaultAction, fd)
      if (failure) {
        // Fix L: the save didn't happen, so put the switch back and say why.
        setEnabled(!next)
        setError(failure)
      } else {
        showSaved(roleDefaultSaved(role, next))
      }
    })
  }

  return (
    <div className="flex flex-none flex-col items-end gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={isPending}
        role="switch"
        aria-checked={enabled}
        aria-label={label}
        aria-describedby={error ? errorId : undefined}
        className={`relative inline-flex h-[26px] w-11 flex-none items-center rounded-full transition-colors focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hmm-focus disabled:cursor-wait disabled:opacity-60 ${
          enabled ? 'bg-hmm-amber' : 'bg-hmm-line-strong'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${enabled ? 'translate-x-[21px]' : 'translate-x-[3px]'}`}
        />
      </button>
      {error && (
        <p id={errorId} role="alert" className="m-0 max-w-[220px] text-right text-[12px] leading-4 text-hmm-err">
          {error}
        </p>
      )}
    </div>
  )
}
